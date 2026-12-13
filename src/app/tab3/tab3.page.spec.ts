import type { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';

import { nextOccurrence } from '../core/models/recurring-movement.model';
import type { RecurringMovement } from '../core/models/recurring-movement.model';

import { Tab3Page } from './tab3.page';

describe('Tab3Page', () => {
  let component: Tab3Page;
  let fixture: ComponentFixture<Tab3Page>;

  beforeEach(async () => {
    fixture = TestBed.createComponent(Tab3Page);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('keeps the original day after a shorter month', () => {
    const rule: RecurringMovement = {
      id: 'rule',
      accountId: 'account',
      categoryId: null,
      type: 'expense',
      amount: 100,
      description: 'Arriendo',
      frequency: 'monthly',
      startDate: '2026-01-31',
      nextDate: '2026-01-31',
      paused: false,
    };
    const february = nextOccurrence(rule);
    expect(february).toBe('2026-02-28');
    expect(nextOccurrence({ ...rule, nextDate: february })).toBe('2026-03-31');
    expect(nextOccurrence({ ...rule, frequency: 'weekly' })).toBe('2026-02-07');
  });
});
