import { inject, Injectable } from '@angular/core';

import { DatabaseService } from '../database/database.service';
import { isCopAmount } from '../models/currency';
import { nextOccurrence } from '../models/recurring-movement.model';
import type { RecurringMovement } from '../models/recurring-movement.model';

import { CategoryService } from './category.service';

@Injectable({ providedIn: 'root' })
export class RecurringMovementService {
  private readonly database = inject(DatabaseService);
  private readonly categories = inject(CategoryService);

  async getAll(): Promise<RecurringMovement[]> {
    const db = await this.database.getConnection();
    const result = await db.query(`
      SELECT id, account_id AS accountId, category_id AS categoryId, type,
        amount, description, frequency, start_date AS startDate, next_date AS nextDate,
        EXISTS(SELECT 1 FROM paused_recurring_movements WHERE rule_id = id) AS paused
      FROM recurring_movements ORDER BY next_date, description;
    `);
    return (result.values ?? []).map((row) => ({ ...row, paused: Boolean(row.paused) }) as RecurringMovement);
  }

  async save(
    input: Omit<RecurringMovement, 'id' | 'nextDate' | 'paused'>,
    existing?: RecurringMovement,
  ): Promise<void> {
    const description = input.description.trim();
    if (!description) throw new Error('Escribe una descripción.');
    if (!isCopAmount(input.amount) || input.amount <= 0) {
      throw new Error('Ingresa un monto en COP mayor que cero.');
    }
    await this.validateDate(input.startDate, existing?.id);

    const db = await this.database.getConnection();
    const account = await db.query('SELECT id FROM accounts WHERE id = ?;', [input.accountId]);
    if (!account.values?.length) throw new Error('Selecciona una cuenta válida.');
    if (input.categoryId !== null) {
      await this.categories.validateSelection(input.categoryId, input.type, input.categoryId === existing?.categoryId);
    }

    const anchor =
      existing && input.startDate === existing.nextDate && input.frequency === existing.frequency
        ? existing.startDate
        : input.startDate;
    const values = [
      input.accountId,
      input.categoryId,
      input.type,
      input.amount,
      description,
      input.frequency,
      anchor,
      input.startDate,
    ];
    if (existing) {
      await db.run(
        `UPDATE recurring_movements SET account_id = ?, category_id = ?, type = ?, amount = ?,
        description = ?, frequency = ?, start_date = ?, next_date = ? WHERE id = ?;`,
        [...values, existing.id],
      );
    } else {
      await db.run(
        `INSERT INTO recurring_movements
        (account_id, category_id, type, amount, description, frequency, start_date, next_date, id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [...values, crypto.randomUUID()],
      );
    }
    await this.database.save();
  }

  async pause(id: string): Promise<void> {
    const db = await this.database.getConnection();
    await db.run('INSERT OR IGNORE INTO paused_recurring_movements (rule_id) VALUES (?);', [id]);
    await this.database.save();
  }

  async resume(id: string, date: string): Promise<void> {
    await this.validateDate(date, id);
    const db = await this.database.getConnection();
    await db.executeSet(
      [
        {
          statement: 'UPDATE recurring_movements SET start_date = ?, next_date = ? WHERE id = ?;',
          values: [date, date, id],
        },
        { statement: 'DELETE FROM paused_recurring_movements WHERE rule_id = ?;', values: [id] },
      ],
      true,
    );
    await this.database.save();
  }

  async skip(rule: RecurringMovement): Promise<void> {
    const db = await this.database.getConnection();
    await db.run(
      `UPDATE recurring_movements SET next_date = ? WHERE id = ? AND next_date = ?
      AND id NOT IN (SELECT rule_id FROM paused_recurring_movements);`,
      [nextOccurrence(rule), rule.id, rule.nextDate],
    );
    await this.database.save();
  }

  private async validateDate(date: string, id?: string): Promise<void> {
    const start = new Date(date + 'T00:00:00Z');
    if (!Number.isFinite(start.getTime()) || start.toISOString().slice(0, 10) !== date) {
      throw new Error('Selecciona una fecha válida.');
    }
    if (id) {
      const db = await this.database.getConnection();
      const confirmed = await db.query(
        'SELECT 1 FROM recurring_confirmations WHERE rule_id = ? AND occurrence_date >= ?;',
        [id, date],
      );
      if (confirmed.values?.length) throw new Error('Elige una fecha posterior al último movimiento confirmado.');
    }
  }
}
