export function localMonth(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function movementMonth(date: string): string {
  return date.length === 10 ? date.slice(0, 7) : localMonth(new Date(date));
}
