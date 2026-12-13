import { isCopAmount, pesosToCents } from '../models/currency';

import { inject, Injectable } from '@angular/core';

import { DatabaseService } from '../database/database.service';
import type { Account, AccountType } from '../models/account.model';

@Injectable({
  providedIn: 'root'
})
export class AccountService {
  private readonly database = inject(DatabaseService);

  async getAll(): Promise<Account[]> {
    const db = await this.database.getConnection();

    const result = await db.query(`
      SELECT
        id,
        name,
        type,
        opening_balance AS openingBalance,
        created_at AS createdAt
      FROM accounts
      ORDER BY created_at DESC;
    `);

    return (result.values ?? []) as Account[];
  }

  async create(
    name: string,
    type: AccountType,
    openingBalance: number
  ): Promise<Account> {

    const cleanName = name.trim();

    if (!cleanName) {
      throw new Error('El nombre es obligatorio');
    }

    if (!isCopAmount(openingBalance) || openingBalance < 0) {
      throw new Error('El saldo debe ser cero o positivo y tener hasta dos decimales');
    }

    const account: Account = {
      id: crypto.randomUUID(),
      name: cleanName,
      type,
      openingBalance,
      createdAt: new Date().toISOString()
    };

    const db = await this.database.getConnection();

    await db.run(
      `INSERT INTO accounts
       (id, name, type, opening_balance, created_at)
       VALUES (?, ?, ?, ?, ?);`,
      [
        account.id,
        account.name,
        account.type,
        account.openingBalance,
        account.createdAt
      ]
    );

    await this.database.save();

    return account;
  }

  async adjustBalance(id: string, balance: number): Promise<void> {
    if (!isCopAmount(balance)) throw new Error('Ingresa un saldo en COP con hasta dos decimales.');

    const db = await this.database.getConnection();
    await db.run(
      `UPDATE accounts SET opening_balance = (? - COALESCE((
        SELECT SUM(CASE WHEN type IN ('income', 'transfer_in') THEN 1 ELSE -1 END * ROUND(amount * 100))
        FROM transactions WHERE account_id = accounts.id
      ), 0)) / 100.0 WHERE id = ?;`,
      [pesosToCents(balance), id]
    );
    await this.database.save();
  }
}
