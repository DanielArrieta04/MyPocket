import { computed, inject, Injectable, signal } from '@angular/core';

import type { Account, AccountType } from '../models/account.model';
import type { Category } from '../models/category.model';
import { pesosToCents } from '../models/currency';
import type { RecurringMovement } from '../models/recurring-movement.model';
import type { Transaction } from '../models/transaction.model';
import { AccountService } from '../services/account.service';
import { CategoryService } from '../services/category.service';
import { TransactionService } from '../services/transaction.service';
import type { MovementChanges, MovementType } from '../services/transaction.service';

@Injectable({
  providedIn: 'root',
})
export class FinanceStore {
  private readonly accountService = inject(AccountService);
  private readonly categoryService = inject(CategoryService);
  private readonly transactionService = inject(TransactionService);

  // Estado interno
  private readonly _accounts = signal<Account[]>([]);
  private readonly _transactions = signal<Transaction[]>([]);
  private readonly _categories = signal<Category[]>([]);
  private readonly _loading = signal(true);
  private loadPromise: Promise<void> | undefined;

  // Estado de solo lectura para las pantallas
  readonly accounts = this._accounts.asReadonly();
  readonly transactions = this._transactions.asReadonly();
  readonly categories = this._categories.asReadonly();
  readonly categoryNames = computed(() => new Map(this.categories().map((category) => [category.id, category.name])));
  readonly loading = this._loading.asReadonly();

  // Saldos calculados automáticamente
  readonly balances = computed(() => {
    const result = new Map<string, number>();

    for (const account of this._accounts()) {
      result.set(account.id, pesosToCents(account.openingBalance));
    }

    for (const movement of this._transactions()) {
      const current = result.get(movement.accountId);

      if (current === undefined) continue;

      const isIncome = movement.type === 'income' || movement.type === 'transfer_in';

      const difference = isIncome ? movement.amount : -movement.amount;

      result.set(movement.accountId, current + pesosToCents(difference));
    }

    for (const [id, cents] of result) result.set(id, cents / 100);
    return result;
  });

  readonly totalBalance = computed(
    () => Array.from(this.balances().values()).reduce((total, balance) => total + pesosToCents(balance), 0) / 100,
  );

  readonly totalIncome = computed(
    () =>
      this._transactions()
        .filter((movement) => movement.type === 'income')
        .reduce((total, movement) => total + pesosToCents(movement.amount), 0) / 100,
  );

  readonly totalExpenses = computed(
    () =>
      this._transactions()
        .filter((movement) => movement.type === 'expense')
        .reduce((total, movement) => total + pesosToCents(movement.amount), 0) / 100,
  );

  balanceFor(accountId: string): number {
    return this.balances().get(accountId) ?? 0;
  }

  // Carga inicial desde SQLite
  load(): Promise<void> {
    this.loadPromise ??= this.loadFromDatabase().catch((error) => {
      this.loadPromise = undefined;
      throw error;
    });
    return this.loadPromise;
  }

  async refreshMovements(): Promise<void> {
    await this.load();
    this._transactions.set(await this.transactionService.getAll());
  }

  private async loadFromDatabase(): Promise<void> {
    this._loading.set(true);

    try {
      const accounts = await this.accountService.getAll();
      const movements = await this.transactionService.getAll();
      const categories = await this.categoryService.getAll();

      this._accounts.set(accounts);
      this._transactions.set(movements);
      this._categories.set(categories);
    } finally {
      this._loading.set(false);
    }
  }

  async saveCategory(name: string, type: Category['type'], id?: string): Promise<void> {
    await this.categoryService.save(name, type, id);
    this._categories.set(await this.categoryService.getAll());
  }

  async setCategoryArchived(id: string, archived: boolean): Promise<void> {
    await this.categoryService.setArchived(id, archived);
    this._categories.set(await this.categoryService.getAll());
  }

  // Crear cuenta y actualizar estado
  async addAccount(name: string, type: AccountType, openingBalance: number): Promise<Account> {
    const account = await this.accountService.create(name, type, openingBalance);

    this._accounts.update((accounts) => [account, ...accounts]);

    return account;
  }

  async adjustAccountBalance(id: string, balance: number): Promise<void> {
    await this.accountService.adjustBalance(id, balance);
    this._accounts.set(await this.accountService.getAll());
  }

  // Registrar movimiento y actualizar estado
  async addMovement(
    accountId: string,
    type: MovementType,
    amount: number,
    description: string,
    categoryId: string | null = null,
    date?: string,
    bankDraftId?: string,
  ): Promise<Transaction> {
    const movement = await this.transactionService.create(
      accountId,
      type,
      amount,
      description,
      categoryId,
      date,
      bankDraftId,
    );

    this._transactions.update((movements) =>
      [movement, ...movements].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    );

    return movement;
  }

  async addTransfer(
    originId: string,
    destinationId: string,
    amount: number,
    description: string,
    date?: string,
    bankDraftId?: string,
    receivingDraftId?: string,
  ): Promise<Transaction> {
    const transfer = await this.transactionService.createTransfer(
      originId,
      destinationId,
      amount,
      description,
      date,
      bankDraftId,
      receivingDraftId,
    );
    this._transactions.update((movements) =>
      [...transfer, ...movements].sort(
        (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
      ),
    );
    return transfer[0];
  }

  async updateMovement(id: string, changes: MovementChanges): Promise<Transaction> {
    const updated = await this.transactionService.update(id, changes);
    const byId = new Map(updated.map((movement) => [movement.id, movement]));
    this._transactions.update((movements) =>
      movements
        .map((movement) => byId.get(movement.id) ?? movement)
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    );
    return updated[0];
  }

  async deleteMovement(id: string): Promise<void> {
    const ids = new Set(await this.transactionService.delete(id));
    this._transactions.update((movements) => movements.filter((movement) => !ids.has(movement.id)));
  }

  async confirmRecurring(rule: RecurringMovement, amount: number): Promise<void> {
    const movement = await this.transactionService.confirmRecurring(rule, amount);
    this._transactions.update((movements) =>
      [movement, ...movements].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    );
  }
}
