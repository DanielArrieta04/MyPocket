export const copCurrency = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function pesosToCents(pesos: number): number {
  return Math.round(pesos * 100);
}

export function isCopAmount(value: unknown): value is number {
  if (typeof value !== 'number') return false;
  const cents = pesosToCents(value);
  return Number.isSafeInteger(cents) && cents / 100 === value;
}
