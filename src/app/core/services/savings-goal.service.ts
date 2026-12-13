import { inject, Injectable } from '@angular/core';

import { DatabaseService } from '../database/database.service';
import { isCopAmount } from '../models/currency';

export interface SavingsGoal {
  id: string;
  name: string;
  target: number;
  saved: number;
}

@Injectable({ providedIn: 'root' })
export class SavingsGoalService {
  private readonly database = inject(DatabaseService);

  async getAll(): Promise<SavingsGoal[]> {
    const db = await this.database.getConnection();
    const result = await db.query('SELECT id, name, target, saved FROM savings_goals ORDER BY name;');
    return (result.values ?? []) as SavingsGoal[];
  }

  async save(goal: SavingsGoal): Promise<void> {
    const name = goal.name.trim();
    if (!name || name.length > 60) throw new Error('Escribe un nombre de 1 a 60 caracteres.');
    if (!isCopAmount(goal.target) || goal.target <= 0 || !isCopAmount(goal.saved) || goal.saved < 0) {
      throw new Error('Ingresa un objetivo mayor que cero y un ahorro válido en COP.');
    }

    const db = await this.database.getConnection();
    await db.run(
      `INSERT INTO savings_goals (id, name, target, saved) VALUES (?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET name = excluded.name, target = excluded.target, saved = excluded.saved;`,
      [goal.id, name, goal.target, goal.saved],
    );
    await this.database.save();
  }
}
