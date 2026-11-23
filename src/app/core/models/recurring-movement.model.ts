import type { TransactionType } from './transaction.model';

export interface RecurringMovement {
  id: string;
  accountId: string;
  categoryId: string | null;
  type: Extract<TransactionType, 'income' | 'expense'>;
  amount: number;
  description: string;
  frequency: 'weekly' | 'monthly';
  startDate: string;
  nextDate: string;
  paused: boolean;
}

export function nextOccurrence(rule: RecurringMovement): string {
  const date = new Date(rule.nextDate + 'T00:00:00Z');
  if (rule.frequency === 'weekly') {
    date.setUTCDate(date.getUTCDate() + 7);
  } else {
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() + 1);
    const end = new Date(date);
    end.setUTCMonth(end.getUTCMonth() + 1, 0);
    date.setUTCDate(Math.min(Number(rule.startDate.slice(8, 10)), end.getUTCDate()));
  }
  return date.toISOString().slice(0, 10);
}
