import { signal } from '@angular/core';
import type { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import type { Account } from '../core/models/account.model';
import type { Transaction } from '../core/models/transaction.model';
import { BudgetService } from '../core/services/budget.service';
import { SharedReceiptService } from '../core/services/shared-receipt.service';
import { FinanceStore } from '../core/store/finance.store';

import { Tab1Page } from './tab1.page';

describe('Tab1Page', () => {
  let component: Tab1Page;
  let fixture: ComponentFixture<Tab1Page>;
  const accounts = signal<Account[]>([]);
  const receipt = signal<{ text: string; pdf: boolean } | null>(null);
  const transactions = signal<Transaction[]>([]);

  beforeEach(async () => {
    transactions.set([]);
    accounts.set([]);
    receipt.set(null);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: FinanceStore,
          useValue: {
            accounts,
            balanceFor: () => 0,
            categories: signal([]),
            categoryNames: signal(new Map()),
            loading: signal(false),
            totalBalance: signal(0),
            totalIncome: signal(0),
            totalExpenses: signal(0),
            transactions,
            load: async () => {},
          },
        },
        {
          provide: SharedReceiptService,
          useValue: { receipt, clear: () => receipt.set(null) },
        },
        {
          provide: BudgetService,
          useValue: { getAll: async () => [{ month: '2026-11', categoryId: 'food', amount: 500000 }] },
        },
      ],
    });
    fixture = TestBed.createComponent(Tab1Page);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('passes the parsed amount to the movement model and preserves the OCR text', () => {
    accounts.set([{ id: 'nequi', name: 'Nequi', type: 'wallet', openingBalance: 0, createdAt: '' }]);
    const text = 'Pago realizado\nValor de venta\n$ 45 . 000 , 75\nFecha\n30/11/2026';
    receipt.set({ text, pdf: false });
    fixture.detectChanges();
    expect(component.dialog()).toBe('movement');
    expect(component.movementAmount).toBe(45000.75);
    expect(component.receiptOcrText).toBe(text);
    expect(receipt()).toBeNull();
  });

  it('projects the budget after editing an expense without counting it twice', async () => {
    const movement: Transaction = {
      id: 'expense',
      accountId: 'account',
      type: 'expense',
      amount: 380000,
      description: 'Mercado',
      date: '2026-11-22',
      createdAt: '2026-11-22',
      transferId: null,
      source: 'manual',
      categoryId: 'food',
      externalId: null,
    };
    transactions.set([movement, { ...movement, id: 'october', date: '2026-10-31' }]);
    component.editMovement(movement);
    await Promise.resolve();
    expect(component.budgetPreview).toEqual({ available: 120000, projected: 120000 });
    component.movementAmount = 510000;
    expect(component.budgetPreview).toEqual({ available: 120000, projected: -10000 });
    component.movementDate = '2026-10-31';
    expect(component.budgetPreview).toBeNull();
  });

  it('combines search, account and date filters without duplicating a transfer', () => {
    const movement: Transaction = {
      id: 'out',
      accountId: 'origin',
      type: 'transfer_out',
      amount: 100,
      description: 'Nómina',
      date: '2026-11-22',
      createdAt: '2026-11-22',
      transferId: 'pair',
      source: 'manual',
      categoryId: null,
      externalId: null,
    };
    transactions.set([
      movement,
      { ...movement, id: 'in', accountId: 'destination', type: 'transfer_in' },
      { ...movement, id: 'expense', accountId: 'destination', type: 'expense', transferId: null },
    ]);
    component.setFilter('description', ' nomina ');
    component.setFilter('accountId', 'destination');
    component.setFilter('type', 'transfer');
    component.setFilter('to', '2026-11-22');
    expect(component.filteredHistory().map((item) => item.id)).toEqual(['out']);
    component.setFilter('to', '2026-11-21');
    expect(component.filteredHistory()).toEqual([]);
    component.clearFilters();
    expect(component.filteredHistory().map((item) => item.id)).toEqual(['out', 'expense']);
  });
});
