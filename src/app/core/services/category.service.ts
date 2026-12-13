import { inject, Injectable } from '@angular/core';

import { DatabaseService } from '../database/database.service';
import type { Category } from '../models/category.model';
import type { TransactionType } from '../models/transaction.model';

@Injectable({ providedIn: 'root' })
export class CategoryService {
  private readonly database = inject(DatabaseService);

  async validateSelection(id: string, type: TransactionType, allowArchived = false): Promise<void> {
    const db = await this.database.getConnection();
    const result = await db.query(
      `
      SELECT c.id, a.category_id IS NOT NULL AS archived
      FROM categories c LEFT JOIN archived_categories a ON a.category_id = c.id
      WHERE c.id = ? AND c.type = ?;
    `,
      [id, type],
    );
    const category = result.values?.[0] as { archived: number } | undefined;
    if (!category) {
      throw new Error('Selecciona una categoría que corresponda al tipo de movimiento.');
    }
    if (category.archived && !allowArchived) {
      throw new Error('La categoría está archivada. Selecciona una categoría activa.');
    }
  }

  async getAll(): Promise<Category[]> {
    const db = await this.database.getConnection();
    const result = await db.query(`
      SELECT c.id, c.name, c.type, a.category_id IS NOT NULL AS archived
      FROM categories c LEFT JOIN archived_categories a ON a.category_id = c.id
      ORDER BY c.name;
    `);
    return ((result.values ?? []) as (Omit<Category, 'archived'> & { archived: number })[]).map((category) => ({
      ...category,
      archived: Boolean(category.archived),
    }));
  }

  async save(name: string, type: Category['type'], id?: string): Promise<void> {
    const normalized = name.trim();
    if (!normalized || normalized.length > 60) {
      throw new Error('Escribe un nombre de 1 a 60 caracteres.');
    }
    if (type !== 'income' && type !== 'expense') {
      throw new Error('Selecciona el tipo de categoría.');
    }

    const db = await this.database.getConnection();
    const comparison = new Intl.Collator('es', { sensitivity: 'base' });
    const categories = await this.getAll();
    if (
      categories.some(
        (category) =>
          category.id !== id && category.type === type && comparison.compare(category.name, normalized) === 0,
      )
    ) {
      throw new Error('Ya existe una categoría de ese tipo con ese nombre.');
    }

    if (id) {
      await db.run('UPDATE categories SET name = ? WHERE id = ? AND type = ?;', [normalized, id, type]);
    } else {
      await db.run('INSERT INTO categories (id, name, type) VALUES (?, ?, ?);', [
        crypto.randomUUID(),
        normalized,
        type,
      ]);
    }
    await this.database.save();
  }

  async setArchived(id: string, archived: boolean): Promise<void> {
    const db = await this.database.getConnection();
    if (archived) {
      await db.run('INSERT OR IGNORE INTO archived_categories (category_id) VALUES (?);', [id]);
    } else {
      await db.run('DELETE FROM archived_categories WHERE category_id = ?;', [id]);
    }
    await this.database.save();
  }
}
