import { inject, Injectable } from '@angular/core';

import { DatabaseService } from '../database/database.service';
import { isCopAmount } from '../models/currency';

import { CategoryService } from './category.service';

export interface MonthlyBudget {
  month: string;
  categoryId: string;
  amount: number;
}

@Injectable({ providedIn: 'root' })
export class BudgetService {
  private readonly database = inject(DatabaseService);
  private readonly categories = inject(CategoryService);

  async getAll(): Promise<MonthlyBudget[]> {
    const db = await this.database.getConnection();
    const result = await db.query('SELECT month, category_id AS categoryId, amount FROM monthly_budgets;');
    return (result.values ?? []) as MonthlyBudget[];
  }

  async save(budget: MonthlyBudget): Promise<void> {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(budget.month)) {
      throw new Error('Selecciona un mes válido.');
    }
    if (!isCopAmount(budget.amount) || budget.amount <= 0) {
      throw new Error('Ingresa un límite en COP mayor que cero.');
    }

    const db = await this.database.getConnection();
    const existing = await db.query('SELECT 1 FROM monthly_budgets WHERE month = ? AND category_id = ?;', [
      budget.month,
      budget.categoryId,
    ]);
    await this.categories.validateSelection(budget.categoryId, 'expense', !!existing.values?.length);

    await db.run(
      `INSERT INTO monthly_budgets (month, category_id, amount) VALUES (?, ?, ?)
       ON CONFLICT(month, category_id) DO UPDATE SET amount = excluded.amount;`,
      [budget.month, budget.categoryId, budget.amount],
    );
    await this.database.save();
  }
}
