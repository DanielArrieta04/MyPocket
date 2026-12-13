import { inject, Injectable } from '@angular/core';
import type { capSQLiteSet } from '@capacitor-community/sqlite';

import { DatabaseService } from '../database/database.service';
import { isCopAmount } from '../models/currency';

type Value = string | number | null;
type Validator = (value: unknown) => boolean;
type BackupRows = Record<string, Value[][]>;

const text: Validator = (value) => typeof value === 'string';
const amount: Validator = (value) => typeof value === 'number' && isCopAmount(value) && value > 0;
const date: Validator = (value) =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(value) && Number.isFinite(Date.parse(value));
const day: Validator = (value) =>
  typeof value === 'string' &&
  value.length === 10 &&
  date(value) &&
  new Date(value).toISOString().slice(0, 10) === value;
const nullable =
  (validate: Validator): Validator =>
  (value) =>
    value === null || validate(value);
const oneOf =
  (...values: string[]): Validator =>
  (value) =>
    typeof value === 'string' && values.includes(value);
const movementType = oneOf('income', 'expense');

// El orden permite restaurar primero las filas referenciadas por otras tablas.
const TABLES: Record<string, Record<string, Validator>> = {
  accounts: {
    id: text,
    name: text,
    type: oneOf('cash', 'bank', 'wallet'),
    opening_balance: isCopAmount,
    created_at: date,
  },
  categories: { id: text, name: text, type: movementType, icon: nullable(text), color: nullable(text) },
  archived_categories: { category_id: text },
  transactions: {
    id: text,
    account_id: text,
    category_id: nullable(text),
    type: oneOf('income', 'expense', 'transfer_in', 'transfer_out'),
    amount,
    date,
    description: text,
    source: oneOf('manual', 'import', 'bank'),
    external_id: nullable(text),
    transfer_id: nullable(text),
    created_at: date,
  },
  monthly_budgets: {
    month: (value) => typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value),
    category_id: text,
    amount,
  },
  recurring_movements: {
    id: text,
    account_id: text,
    category_id: nullable(text),
    type: movementType,
    amount,
    description: text,
    frequency: oneOf('weekly', 'monthly'),
    start_date: day,
    next_date: day,
  },
  recurring_confirmations: { rule_id: text, occurrence_date: day },
  paused_recurring_movements: { rule_id: text },
  savings_goals: { id: text, name: text, target: amount, saved: (value) => isCopAmount(value) && Number(value) >= 0 },
  expense_favorites: { id: text, account_id: text, category_id: nullable(text), description: text },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

@Injectable({ providedIn: 'root' })
export class BackupService {
  private readonly database = inject(DatabaseService);

  async export(): Promise<string> {
    const entries = Object.entries(TABLES);
    const width = Math.max(...entries.map(([, fields]) => Object.keys(fields).length));
    const query = entries
      .map(([table, fields]) => {
        const columns = Object.keys(fields);
        const values = Array.from({ length: width }, (_, index) => `${columns[index] ?? 'NULL'} AS v${index}`);
        return `SELECT '${table}' AS table_name, ${values.join(', ')} FROM ${table}`;
      })
      .join(' UNION ALL ');
    const db = await this.database.getConnection();
    const result = await db.query(query);
    const tables: BackupRows = Object.fromEntries(entries.map(([name]) => [name, []]));
    for (const row of result.values ?? []) {
      const name = row.table_name as string;
      tables[name].push(Object.keys(TABLES[name]).map((_, index) => row[`v${index}`] as Value));
    }
    return JSON.stringify({ format: 'mypocket-backup', version: 4, exportedAt: new Date().toISOString(), tables });
  }

  readBackup(contents: string): BackupRows {
    let value: unknown;
    try {
      value = JSON.parse(contents);
    } catch {
      throw new Error('El archivo no contiene una copia JSON válida.');
    }
    if (
      !isRecord(value) ||
      value['format'] !== 'mypocket-backup' ||
      ![1, 2, 3, 4].some((version) => version === value['version']) ||
      !isRecord(value['tables'])
    ) {
      throw new Error('El archivo no es una copia compatible de MyPocket.');
    }

    const tables = value['tables'];
    return Object.fromEntries(
      Object.entries(TABLES).map(([name, fields]) => {
        if (value['version'] === 1 && name === 'savings_goals') return [name, []];
        if ((value['version'] === 1 || value['version'] === 2) && name === 'paused_recurring_movements')
          return [name, []];
        if (value['version'] !== 4 && name === 'expense_favorites') return [name, []];
        const rows = tables[name];
        const validators = Object.values(fields);
        if (
          !Array.isArray(rows) ||
          !rows.every(
            (row) =>
              Array.isArray(row) &&
              row.length === validators.length &&
              validators.every((validate, index) => validate(row[index])),
          )
        ) {
          throw new Error(`La copia contiene datos inválidos en ${name}.`);
        }
        return [name, rows as Value[][]];
      }),
    );
  }

  async restore(rows: BackupRows): Promise<void> {
    const tables = Object.entries(TABLES);
    const statements: capSQLiteSet[] = tables
      .slice()
      .reverse()
      .map(([table]) => ({
        statement: `DELETE FROM ${table};`,
        values: [],
      }));
    for (const [table, fields] of tables) {
      const columns = Object.keys(fields);
      const statement = `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')});`;
      for (const values of rows[table]) statements.push({ statement, values });
    }
    const db = await this.database.getConnection();
    await db.executeSet(statements, true);
    await this.database.save();
  }
}
