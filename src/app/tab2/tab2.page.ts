import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { IonHeader, IonToolbar, IonTitle, IonContent, IonSelect, IonSelectOption } from '@ionic/angular';
import { IosDatetimeFieldComponent } from '../ui/ios-datetime-field.component';

import { copCurrency } from '../core/models/currency';
import { BudgetService } from '../core/services/budget.service';
import type { MonthlyBudget } from '../core/services/budget.service';
import { FinanceStore } from '../core/store/finance.store';

function localMonth(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${date.getFullYear()}-${month}`;
}

const CATEGORY_COLORS = [
  '#2563eb', '#0f9d83', '#e67721', '#8b5cf6', '#dc4768',
  '#0891b2', '#a16207', '#69738a',
];

@Component({
  selector: 'app-tab2',
  templateUrl: 'tab2.page.html',
  styleUrls: ['tab2.page.scss'],
  imports: [IosDatetimeFieldComponent, IonSelect, IonSelectOption, FormsModule, IonHeader, IonToolbar, IonTitle, IonContent, RouterLink],
})
export class Tab2Page {
  private readonly finance = inject(FinanceStore);
  private readonly budgetService = inject(BudgetService);
  private readonly budgets = signal<MonthlyBudget[]>([]);
  readonly currency = copCurrency;

  readonly month = signal(localMonth(new Date()));
  readonly loading = this.finance.loading;
  readonly error = signal('');
  readonly loadingBudgets = signal(false);
  readonly savingBudget = signal(false);
  readonly budgetError = signal('');
  readonly expenseCategories = computed(() =>
    this.finance.categories().filter(category =>
      category.type === 'expense' && (!category.archived ||
        this.budgetProgress().some(budget => budget.categoryId === category.id))
    )
  );
  budgetCategoryId = '';
  budgetAmount: number | null = null;
  readonly percent = new Intl.NumberFormat('es-CO', {
    style: 'percent',
    maximumFractionDigits: 1,
  });

  readonly summary = computed(() => this.summarize(this.month()));
  private readonly monthLabel = new Intl.DateTimeFormat('es-CO', { month: 'long', year: 'numeric' });

  readonly comparison = computed(() => {
    const date = new Date(this.month() + '-01T12:00:00');
    date.setMonth(date.getMonth() - 1);
    const previous = this.summarize(localMonth(date));
    const current = this.summary();
    const before = new Map(previous.categories.map(category => [category.id, category]));
    const now = new Map(current.categories.map(category => [category.id, category]));
    const categories = [...new Set([...now.keys(), ...before.keys()])].map(id => {
      const currentCategory = now.get(id);
      const previousCategory = before.get(id);
      const currentAmount = currentCategory?.amount ?? 0;
      const previousAmount = previousCategory?.amount ?? 0;
      return {
        id,
        name: currentCategory?.name ?? previousCategory?.name,
        current: currentAmount,
        previous: previousAmount,
        difference: currentAmount - previousAmount,
      };
    }).filter(category => category.difference !== 0)
      .sort((a, b) => Math.abs(b.difference) - Math.abs(a.difference));

    return {
      previousLabel: this.monthLabel.format(date),
      available: previous.income > 0 || previous.expenses > 0,
      expenseDifference: current.expenses - previous.expenses,
      categories,
    };
  });

  private summarize(month: string) {
    const [year, monthNumber] = month.split('-').map(Number);
    const days = new Date(year, monthNumber, 0).getDate();
    const periods = Array.from({ length: Math.ceil(days / 7) }, (_, index) => ({
      start: index * 7 + 1,
      end: Math.min((index + 1) * 7, days),
      amount: 0,
    }));
    const categoryNames = this.finance.categoryNames();
    const expensesByCategory = new Map<string | null, number>();
    let income = 0;
    let expenses = 0;

    for (const movement of this.finance.transactions()) {
      const dateOnly = movement.date.length === 10;
      const date = new Date(movement.date);
      const movementMonth = dateOnly ? movement.date.slice(0, 7) : localMonth(date);
      if (movementMonth !== month) continue;

      if (movement.type === 'income') {
        income += movement.amount;
      } else if (movement.type === 'expense') {
        expenses += movement.amount;
        const day = dateOnly ? Number(movement.date.slice(8, 10)) : date.getDate();
        const period = periods[Math.floor((day - 1) / 7)];
        if (period) period.amount += movement.amount;
        const categoryId = categoryNames.has(movement.categoryId ?? '') ? movement.categoryId : null;
        expensesByCategory.set(categoryId, (expensesByCategory.get(categoryId) ?? 0) + movement.amount);
      }
    }

    const categories = Array.from(expensesByCategory, ([id, amount]) => ({
      id,
      name: id ? categoryNames.get(id) ?? 'Sin categoría' : 'Sin categoría',
      amount,
    })).sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name, 'es'));

    return { income, expenses, categories, periods };
  }

  readonly categoryChart = computed(() => {
    const { categories, expenses } = this.summary();
    let cumulative = 0;
    const segments = categories.map((category, index) => {
      const color = CATEGORY_COLORS[index % CATEGORY_COLORS.length];
      const share = category.amount / expenses;
      const start = cumulative;
      cumulative += category.amount;
      return {
        ...category, color, share,
        stop: `${color} ${(start / expenses) * 100}% ${(cumulative / expenses) * 100}%`,
      };
    });

    return {
      segments,
      background: `conic-gradient(${segments.map(segment => segment.stop).join(', ')})`,
    };
  });

  readonly largestPeriod = computed(() =>
    Math.max(...this.summary().periods.map(period => period.amount), 1)
  );

  readonly budgetProgress = computed(() => {
    const month = this.month();
    const names = this.finance.categoryNames();
    const spentByCategory = new Map(this.summary().categories.map(category => [category.id, category.amount]));
    return this.budgets().filter(budget => budget.month === month).map(budget => {
      const spent = spentByCategory.get(budget.categoryId) ?? 0;
      return {
        ...budget,
        name: names.get(budget.categoryId) ?? 'Categoría',
        spent,
        remaining: budget.amount - spent,
      };
    }).sort((a, b) => a.name.localeCompare(b.name, 'es'));
  });

  readonly exceededBudgets = computed(() => this.budgetProgress().filter(budget => budget.remaining < 0));

  async ionViewWillEnter(): Promise<void> {
    this.error.set('');
    this.loadingBudgets.set(true);
    try {
      const [, budgets] = await Promise.all([this.finance.load(), this.budgetService.getAll()]);
      this.budgets.set(budgets);
    } catch {
      this.error.set('No se pudo cargar el resumen.');
    } finally {
      this.loadingBudgets.set(false);
    }
  }

  selectMonth(value: string): void {
    if (/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) {
      this.month.set(value);
      this.selectBudgetCategory(this.budgetCategoryId);
    }
  }

  selectBudgetCategory(categoryId: string): void {
    this.budgetCategoryId = categoryId;
    this.budgetAmount = this.budgetProgress().find(budget => budget.categoryId === categoryId)?.amount ?? null;
    this.budgetError.set('');
  }

  async saveBudget(): Promise<void> {
    if (this.savingBudget()) return;
    const budget = { month: this.month(), categoryId: this.budgetCategoryId, amount: this.budgetAmount ?? 0 };
    this.savingBudget.set(true);
    this.budgetError.set('');
    try {
      await this.budgetService.save(budget);
      this.budgets.update(budgets => [
        ...budgets.filter(item => item.month !== budget.month || item.categoryId !== budget.categoryId),
        budget,
      ]);
    } catch (error) {
      this.budgetError.set(error instanceof Error ? error.message : 'No se pudo guardar el presupuesto.');
    } finally {
      this.savingBudget.set(false);
    }
  }
}
