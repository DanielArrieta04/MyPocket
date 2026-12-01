import { describe, expect, it } from 'vitest';
import { suggestNequiToNu, type BankDraft } from './bank-alerts.service';

describe('suggestNequiToNu', () => {
  const from: BankDraft = { id: 'out', amount: 11000, direction: 'expense', postedAt: 1000 };
  const to: BankDraft = { id: 'in', amount: 11000, direction: 'income', postedAt: 2000, bank: 'Nu' };

  it('suggests an unambiguous match including older Nequi drafts', () => {
    expect(suggestNequiToNu([to, from]).get(to.id)).toEqual(from);
  });

  it('leaves repeated amounts unresolved in either direction', () => {
    expect(suggestNequiToNu([from, to, { ...from, id: 'out-2' }]).size).toBe(0);
    expect(suggestNequiToNu([from, to, { ...to, id: 'in-2' }]).size).toBe(0);
  });

  it('requires both amounts, different banks and nearby alerts', () => {
    expect(suggestNequiToNu([from, { ...to, postedAt: from.postedAt + 120001 }]).size).toBe(0);
    expect(suggestNequiToNu([{ ...from, amount: null }, to]).size).toBe(0);
    expect(suggestNequiToNu([from, { ...to, bank: 'Nequi' }]).size).toBe(0);
  });
});
