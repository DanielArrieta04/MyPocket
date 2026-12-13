import { inject, Injectable, signal } from '@angular/core';

import { DatabaseService } from '../database/database.service';
import type { Transaction } from '../models/transaction.model';

export type ExpenseFavorite = Pick<Transaction, 'id' | 'accountId' | 'categoryId' | 'description'>;

@Injectable({ providedIn: 'root' })
export class ExpenseFavoriteService {
  private readonly database = inject(DatabaseService);
  private readonly items = signal<ExpenseFavorite[]>([]);
  private loadPromise?: Promise<void>;
  readonly favorites = this.items.asReadonly();

  load(): Promise<void> {
    this.loadPromise ??= this.loadFromDatabase().catch((error) => {
      this.loadPromise = undefined;
      throw error;
    });
    return this.loadPromise;
  }

  private async loadFromDatabase(): Promise<void> {
    const db = await this.database.getConnection();
    const result = await db.query(`
      SELECT id, account_id AS accountId, category_id AS categoryId, description
      FROM expense_favorites ORDER BY description, id;
    `);
    this.items.set((result.values ?? []) as ExpenseFavorite[]);
  }

  async add(movement: Transaction, description: string): Promise<void> {
    const name = description.trim();
    if (movement.type !== 'expense' || !name || name.length > 150) {
      throw new Error('Escribe un nombre de 1 a 150 caracteres para el favorito.');
    }
    await this.load();
    const favorite = {
      id: movement.id,
      accountId: movement.accountId,
      categoryId: movement.categoryId,
      description: name,
    };
    const db = await this.database.getConnection();
    await db.run(
      'INSERT OR IGNORE INTO expense_favorites (id, account_id, category_id, description) VALUES (?, ?, ?, ?);',
      [favorite.id, favorite.accountId, favorite.categoryId, favorite.description],
    );
    await this.database.save();
    this.items.update((items) =>
      items.some((item) => item.id === favorite.id)
        ? items
        : [...items, favorite].sort((a, b) => a.description.localeCompare(b.description, 'es')),
    );
  }

  async remove(id: string): Promise<void> {
    await this.load();
    const db = await this.database.getConnection();
    await db.run('DELETE FROM expense_favorites WHERE id = ?;', [id]);
    await this.database.save();
    this.items.update((items) => items.filter((item) => item.id !== id));
  }
}
