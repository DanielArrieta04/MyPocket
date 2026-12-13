import { inject, Injectable } from '@angular/core';

import { DatabaseService } from '../database/database.service';
import { isCopAmount } from '../models/currency';
import { nextOccurrence } from '../models/recurring-movement.model';
import type { RecurringMovement } from '../models/recurring-movement.model';
import type { Transaction } from '../models/transaction.model';

import { CategoryService } from './category.service';

export type MovementType = 'income' | 'expense';

export interface MovementChanges {
  accountId: string;
  destinationId: string;
  amount: number;
  description: string;
  categoryId: string | null;
  date: string;
}

const INSERT_TRANSACTION = `INSERT INTO transactions (
  id, account_id, category_id, type,
  amount, date, description, source,
  external_id, transfer_id, created_at
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`;

const SELECT_TRANSACTIONS = `
  SELECT
    id,
    account_id AS accountId,
    category_id AS categoryId,
    type,
    amount,
    date,
    description,
    source,
    external_id AS externalId,
    transfer_id AS transferId,
    created_at AS createdAt
  FROM transactions`;

function insertValues(transaction: Transaction) {
  return [
    transaction.id,
    transaction.accountId,
    transaction.categoryId,
    transaction.type,
    transaction.amount,
    transaction.date,
    transaction.description,
    transaction.source,
    transaction.externalId,
    transaction.transferId,
    transaction.createdAt,
  ];
}

@Injectable({
  providedIn: 'root',
})
export class TransactionService {
  private readonly database = inject(DatabaseService);
  private readonly categories = inject(CategoryService);

  async confirmRecurring(rule: RecurringMovement, amount: number): Promise<Transaction> {
    if (!isCopAmount(amount) || amount <= 0) {
      throw new Error('Ingresa un monto en COP mayor que cero.');
    }
    const db = await this.database.getConnection();
    const movement: Transaction = {
      id: crypto.randomUUID(),
      accountId: rule.accountId,
      categoryId: rule.categoryId,
      type: rule.type,
      amount,
      date: rule.nextDate,
      description: rule.description,
      source: 'manual',
      externalId: null,
      transferId: null,
      createdAt: new Date().toISOString(),
    };
    await db.executeSet(
      [
        {
          statement: `INSERT INTO recurring_confirmations (rule_id, occurrence_date) VALUES (
          (SELECT id FROM recurring_movements WHERE id = ? AND next_date = ?
           AND id NOT IN (SELECT rule_id FROM paused_recurring_movements)), ?
        );`,
          values: [rule.id, rule.nextDate, rule.nextDate],
        },
        { statement: INSERT_TRANSACTION, values: insertValues(movement) },
        {
          statement: 'UPDATE recurring_movements SET next_date = ? WHERE id = ?;',
          values: [nextOccurrence(rule), rule.id],
        },
      ],
      true,
    );
    await this.database.save();
    return movement;
  }

  async getAll(): Promise<Transaction[]> {
    const db = await this.database.getConnection();

    const result = await db.query(`${SELECT_TRANSACTIONS} ORDER BY date DESC, created_at DESC;`);

    return (result.values ?? []) as Transaction[];
  }

  async create(
    accountId: string,
    type: MovementType,
    amount: number,
    description: string,
    categoryId: string | null = null,
    date?: string,
    bankDraftId?: string,
  ): Promise<Transaction> {
    if (!accountId) {
      throw new Error('Selecciona una cuenta');
    }

    if (type !== 'income' && type !== 'expense') {
      throw new Error('Tipo de movimiento inválido');
    }

    if (!isCopAmount(amount) || amount <= 0) {
      throw new Error('El importe en COP debe ser mayor que cero y tener hasta dos decimales');
    }

    const db = await this.database.getConnection();

    const account = await db.query('SELECT id FROM accounts WHERE id = ?;', [accountId]);

    if (!account.values?.length) {
      throw new Error('La cuenta seleccionada no existe');
    }

    if (categoryId !== null) {
      await this.categories.validateSelection(categoryId, type);
    }

    const now = new Date().toISOString();

    const transaction: Transaction = {
      id: bankDraftId ?? crypto.randomUUID(),
      accountId,
      categoryId,
      type,
      amount,
      date: date ?? now,
      description: description.trim(),
      source: bankDraftId ? 'bank' : 'manual',
      externalId: bankDraftId ?? null,
      transferId: null,
      createdAt: now,
    };

    await db.run(INSERT_TRANSACTION, insertValues(transaction));

    await this.database.save();

    return transaction;
  }

  async createTransfer(
    originId: string,
    destinationId: string,
    amount: number,
    description: string,
    date?: string,
    bankDraftId?: string,
    receivingDraftId?: string,
  ): Promise<[Transaction, Transaction]> {
    if (!originId || !destinationId || originId === destinationId) {
      throw new Error('Selecciona dos cuentas distintas');
    }

    if (!isCopAmount(amount) || amount <= 0) {
      throw new Error('El importe en COP debe ser mayor que cero y tener hasta dos decimales');
    }

    const db = await this.database.getConnection();
    const accounts = await db.query('SELECT id FROM accounts WHERE id IN (?, ?);', [originId, destinationId]);

    if (accounts.values?.length !== 2) {
      throw new Error('Una de las cuentas seleccionadas no existe');
    }

    const now = new Date().toISOString();
    const outgoing: Transaction = {
      id: bankDraftId ?? crypto.randomUUID(),
      accountId: originId,
      categoryId: null,
      type: 'transfer_out',
      amount,
      date: date ?? now,
      description: description.trim(),
      source: bankDraftId ? 'bank' : 'manual',
      externalId: bankDraftId ?? null,
      transferId: crypto.randomUUID(),
      createdAt: now,
    };
    const incoming: Transaction = {
      ...outgoing,
      id: receivingDraftId ?? crypto.randomUUID(),
      externalId: receivingDraftId ?? outgoing.externalId,
      accountId: destinationId,
      type: 'transfer_in',
    };

    await db.executeSet(
      [outgoing, incoming].map((transaction) => ({
        statement: INSERT_TRANSACTION,
        values: insertValues(transaction),
      })),
      true,
    );
    await this.database.save();

    return [outgoing, incoming];
  }

  private async getOperation(id: string): Promise<Transaction[]> {
    const db = await this.database.getConnection();
    const result = await db.query(
      `${SELECT_TRANSACTIONS}
      WHERE id = ? OR (
        type IN ('transfer_out', 'transfer_in') AND transfer_id = (
          SELECT transfer_id FROM transactions WHERE id = ? AND type IN ('transfer_out', 'transfer_in')
        )
      );`,
      [id, id],
    );
    const movements = (result.values ?? []) as Transaction[];
    const movement = movements.find((item) => item.id === id);
    if (!movement) {
      throw new Error('El movimiento ya no existe');
    }
    if (movement.type === 'income' || movement.type === 'expense') return [movement];

    const outgoing = movements.find((item) => item.type === 'transfer_out');
    const incoming = movements.find((item) => item.type === 'transfer_in');
    if (movements.length !== 2 || !outgoing || !incoming) {
      throw new Error('No se encontraron ambos movimientos de la transferencia');
    }
    return [outgoing, incoming];
  }

  async update(id: string, changes: MovementChanges): Promise<Transaction[]> {
    if (!isCopAmount(changes.amount) || changes.amount <= 0) {
      throw new Error('El importe en COP debe ser mayor que cero y tener hasta dos decimales');
    }
    if (!Number.isFinite(Date.parse(changes.date))) {
      throw new Error('Selecciona una fecha válida');
    }

    const operation = await this.getOperation(id);
    const transfer = operation.length === 2;
    const accountIds = transfer ? [changes.accountId, changes.destinationId] : [changes.accountId];
    if (transfer && changes.accountId === changes.destinationId) {
      throw new Error('Selecciona dos cuentas distintas');
    }

    const db = await this.database.getConnection();
    const placeholders = accountIds.map(() => '?').join(', ');
    const accounts = await db.query(`SELECT id FROM accounts WHERE id IN (${placeholders});`, accountIds);
    if (accounts.values?.length !== accountIds.length) {
      throw new Error('Selecciona las cuentas del movimiento');
    }

    const categoryId = transfer ? null : changes.categoryId;
    if (categoryId !== null) {
      await this.categories.validateSelection(categoryId, operation[0].type, categoryId === operation[0].categoryId);
    }

    const updated = operation.map((movement, index) => ({
      ...movement,
      accountId: accountIds[index],
      categoryId,
      amount: changes.amount,
      date: changes.date,
      description: changes.description.trim(),
    }));
    await db.executeSet(
      updated.map((movement) => ({
        statement:
          'UPDATE transactions SET account_id = ?, category_id = ?, amount = ?, date = ?, description = ? WHERE id = ?;',
        values: [
          movement.accountId,
          movement.categoryId,
          movement.amount,
          movement.date,
          movement.description,
          movement.id,
        ],
      })),
      true,
    );
    await this.database.save();
    return updated;
  }

  async delete(id: string): Promise<string[]> {
    const operation = await this.getOperation(id);
    const ids = operation.map((movement) => movement.id);
    const db = await this.database.getConnection();
    const placeholders = ids.map(() => '?').join(', ');
    await db.run(`DELETE FROM transactions WHERE id IN (${placeholders});`, ids);
    await this.database.save();
    return ids;
  }
}
