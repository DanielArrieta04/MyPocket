import { signal } from '@angular/core';
import type { ComponentFixture } from '@angular/core/testing';
import { DeferBlockBehavior, DeferBlockState, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import type { Transaction } from '../core/models/transaction.model';
import { BudgetService } from '../core/services/budget.service';
import type { MonthlyBudget } from '../core/services/budget.service';
import { FinanceStore } from '../core/store/finance.store';

import { Tab2Page } from './tab2.page';

describe('Tab2Page', () => {
  let component: Tab2Page;
  let fixture: ComponentFixture<Tab2Page>;
  const transactions = signal<Transaction[]>([]);
  let savedBudgets: MonthlyBudget[];

  beforeEach(async () => {
    transactions.set([]);
    savedBudgets = [];
    TestBed.configureTestingModule({
      deferBlockBehavior: DeferBlockBehavior.Manual,
      providers: [
        provideRouter([]),
        {
          provide: FinanceStore,
          useValue: {
            transactions,
            loading: signal(false),
            categories: signal([{ id: 'transport', name: 'Transporte', type: 'expense' }]),
            categoryNames: signal(new Map([['transport', 'Transporte']])),
            load: async () => {},
          },
        },
        {
          provide: BudgetService,
          useValue: {
            getAll: async () => savedBudgets,
            save: async (budget: MonthlyBudget) => {
              savedBudgets = savedBudgets.filter(
                (item) => item.month !== budget.month || item.categoryId !== budget.categoryId,
              );
              savedBudgets.push(budget);
            },
          },
        },
      ],
    });
    fixture = TestBed.createComponent(Tab2Page);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('tracks the limit by month and recalculates the remaining amount after expense changes', async () => {
    component.selectMonth('2026-11');
    component.selectBudgetCategory('transport');
    component.budgetAmount = 100;
    await component.saveBudget();

    transactions.set([
      {
        id: 'expense',
        type: 'expense',
        amount: 120,
        date: '2026-11-01',
        categoryId: 'transport',
        accountId: 'account',
        description: '',
        source: 'manual',
        externalId: null,
        transferId: null,
        createdAt: '2026-11-01',
      },
    ]);
    expect(component.budgetProgress()[0].remaining).toBe(-20);

    component.selectMonth('2026-12');
    expect(component.budgetProgress()).toEqual([]);
    component.selectMonth('2026-11');
    expect(component.budgetAmount).toBe(100);
    component.budgetAmount = 150;
    await component.saveBudget();
    await component.ionViewWillEnter();
    expect(component.budgetProgress()).toMatchObject([{ amount: 150, remaining: 30 }]);
  });

  it('groups reactive expenses for the selected local month and excludes transfers', async () => {
    const movement = (
      id: string,
      type: Transaction['type'],
      amount: number,
      date: string,
      categoryId: string | null = null,
    ): Transaction => ({
      id,
      type,
      amount,
      date,
      categoryId,
      accountId: 'account',
      description: '',
      source: 'manual',
      externalId: null,
      transferId: null,
      createdAt: date,
    });
    const lastDay = new Date(2026, 10, 30, 23, 59).toISOString();
    component.selectMonth('2026-11');
    transactions.set([
      movement('1', 'income', 100, '2026-11-01'),
      movement('2', 'expense', 40, lastDay, 'transport'),
      movement('3', 'expense', 15, '2026-11-15'),
      movement('4', 'transfer_out', 500, '2026-11-15'),
      movement('5', 'transfer_in', 500, '2026-11-15'),
      movement('6', 'expense', 200, '2026-12-01'),
    ]);
    expect(component.summary()).toEqual({
      income: 100,
      expenses: 55,
      categories: [
        { id: 'transport', name: 'Transporte', amount: 40 },
        { id: null, name: 'Sin categoría', amount: 15 },
      ],
      periods: [
        { start: 1, end: 7, amount: 0 },
        { start: 8, end: 14, amount: 0 },
        { start: 15, end: 21, amount: 15 },
        { start: 22, end: 28, amount: 0 },
        { start: 29, end: 30, amount: 40 },
      ],
    });
    expect(component.categoryChart().segments[0].share).toBeCloseTo(40 / 55);
    fixture.detectChanges();
    for (const block of await fixture.getDeferBlocks()) {
      await block.render(DeferBlockState.Complete);
    }
    const view = fixture.nativeElement as HTMLElement;
    expect(view.querySelectorAll('.bar')).toHaveLength(5);
    expect(view.querySelector('.categories')?.textContent).toContain('Transporte');
    component.selectMonth('2026-12');
    expect(component.summary().expenses).toBe(200);
  });
});
