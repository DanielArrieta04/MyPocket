import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Capacitor, registerPlugin } from '@capacitor/core';
import type { PluginListenerHandle } from '@capacitor/core';

import { isCopAmount } from '../models/currency';

interface SharedReceipt {
  text: string;
  pdf: boolean;
}

interface SharedReceiptPlugin {
  pickImages(): Promise<void>;
  addListener(event: 'receipt', callback: (result: SharedReceipt) => void): Promise<PluginListenerHandle>;
}

const plugin = registerPlugin<SharedReceiptPlugin>('SharedReceipt');
const months = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

const totalLabel =
  /^(?:total(?:\s+(?:pagado|del pago|enviado|recibido|a pagar))?|valor total|monto total)\b\s*[:?]?\s*/i;
const saleLabel = /^valor\s+de\s+(?:la\s+)?venta\b\s*[:?]?\s*/i;
const amountLabel =
  /^(?:usted envio|cuanto(?:\s+(?:pagaste|enviaste|recibiste))?|(?:monto|valor)(?:\s+(?:pagado|enviado|recibido|de la transferencia|del movimiento|del pago))?)\b\s*[:?]?\s*/i;
const amountField = /^(?:COP\s*)?[$S§]?\s*(\d+(?:(?:\s*[.,]\s*|\s+(?=\d{3}\b))\d+)*)(?:\s*COP)?$/i;

function readAmount(text: string): { amount: number; fractional: boolean } | null {
  const token = amountField
    .exec(text)?.[1]
    .replace(/(\d)\s+(?=\d{3}\b)/g, '$1.')
    .replace(/\s/g, '');
  if (!token) return null;
  const colombian = /^(\d+|\d{1,3}(?:\.\d{3})+)(?:,(\d{2}))?$/.exec(token);
  const english = /^(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{2}))?$/.exec(token);
  // OCR can read the decimal comma as a second dot in a Colombian amount.
  const ocrDecimalDot = /^(\d{1,3}(?:\.\d{3})+)\.(\d{2})$/.exec(token);
  const match = colombian ?? english ?? ocrDecimalDot;
  if (!match) return null;
  const amount = Number(match[1].replace(/[.,]/g, '') + '.' + (match[2] ?? '00'));
  return isCopAmount(amount) && amount > 0 ? { amount, fractional: Number(match[2] ?? 0) > 0 } : null;
}

function receiptAmount(lines: string[]): ReturnType<typeof readAmount> {
  for (const label of [totalLabel, saleLabel, amountLabel]) {
    const matches = lines.some((line) => label.test(line));
    if (label === saleLabel && matches && lines.some((line) => /^propina\b/i.test(line))) return null;
    const candidates = lines.flatMap((line, index) => {
      if (!label.test(line)) return [];
      const tail = line.replace(label, '');
      const following = lines[index + 1] ?? '';
      const afterFollowing = lines[index + 2] ?? '';
      // The receipt background can be recognized as a stray line between label and value.
      const strayLine =
        following &&
        !/[\d$]/.test(following) &&
        !/^(?:fecha|referencia|llave|banco|numero|saldo|propina|subtotal|comision|impuesto|para|de|valor|monto|total|cuanto)\b/i.test(
          following,
        );
      const separated = !tail && strayLine && /^(?:COP\s*)?\$\s*\d/i.test(afterFollowing);
      const firstIndex = tail ? index : index + (separated ? 2 : 1);
      let field = tail || lines[firstIndex] || '';
      let next = firstIndex + 1;
      if (/^(?:COP\s*)?[$S§]?$/i.test(field) && field) {
        field += ' ' + (lines[next++] || '');
      }
      if (/^[.,]\s*\d{2}$/.test(lines[next] ?? '')) field += lines[next];
      const value = readAmount(field);
      return value ? [value] : [];
    });
    if (candidates.length) {
      const first = candidates[0];
      return candidates.every((item) => item.amount === first.amount && item.fractional === first.fractional)
        ? first
        : null;
    }
    if (matches) return null;
  }
  const currencyLines = lines.filter((line) => /^(?:COP\s*)?\$/.test(line));
  return currencyLines.length === 1 ? readAmount(currencyLines[0]) : null;
}

function calendarDate(year: number, month: number, day: number): string {
  if (year < 1900 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31) return '';
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCDate() === day ? date.toISOString().slice(0, 10) : '';
}

export function parseReceipt(text: string): {
  amount: number | null;
  fractional: boolean;
  date: string;
  time?: string;
  bank?: 'Davivienda';
  destinationBank?: 'Nequi';
  description: string;
  type: 'income' | 'expense';
} {
  const clean = text.normalize('NFD').replace(/\p{Diacritic}|[¿¡]/gu, '');
  const lines = clean
    .replace(/^(valor(?:[^\S\r\n]+de)?)\s*\r?\n\s*((?:de\s+)?(?:la\s+)?venta\b)/gim, '$1 $2')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const money = receiptAmount(lines);
  const davivienda =
    /(?:^|\n)\s*(?:banco\s+)?davivienda(?:\s+s\.?\s*a\.?)?\s*(?:\n|$)|\bapp davivienda\b/i.test(clean) ||
    (/\btransferencia exitosa\b/i.test(clean) && /\busted envio\b/i.test(clean) && /\ba la llave\b/i.test(clean));
  const destination = davivienda ? text.match(/a la llave\s+([^\r\n]+)\s+de[ \t]+([^\r\n]+)/i) : null;
  const namedDate = clean.toLowerCase().match(/\b(\d{1,2})\s+(?:de\s+)?([a-z]+)(?:\s+de\s+|,\s*)(\d{4})\b/);
  const numericDate = clean.match(/\bfecha\b\s*[:\n]?\s*(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{4})\b/i);
  const date = namedDate
    ? calendarDate(+namedDate[3], months.indexOf(namedDate[2]) + 1, +namedDate[1])
    : numericDate
      ? calendarDate(+numericDate[3], +numericDate[2], +numericDate[1])
      : '';
  const dateMatch = namedDate ?? numericDate;
  const clock =
    date && dateMatch
      ? clean
          .slice(dateMatch.index! + dateMatch[0].length)
          .match(/^\s*(?:a las\s*)?[,–-]?\s*(\d{1,2}):([0-5]\d)(?::([0-5]\d))?\s*([ap])?\.?\s*m?\.?/i)
      : null;
  const hour = Number(clock?.[1]);
  const meridiem = clock?.[4]?.toLowerCase();
  const time =
    clock && (meridiem ? hour >= 1 && hour <= 12 : hour <= 23)
      ? String(meridiem ? (hour % 12) + (meridiem === 'p' ? 12 : 0) : hour).padStart(2, '0') +
        ':' +
        clock[2] +
        ':' +
        (clock[3] ?? '00')
      : '';
  const recipient =
    destination?.[2] ??
    text.match(
      /^(?:¿)?(?:a d[oó]nde lleg[oó] la plata|a qui[eé]n le enviaste|comercio|destinatario|beneficiario|remitente|(?:de|para)[^\S\r\n]*(?=[:\r\n]))\s*[?:]?[^\S\r\n]*(?:\r?\n)?([^\r\n]+)/im,
    )?.[1];
  const description = recipient?.trim().slice(0, 150) ?? '';
  return {
    amount: money?.amount ?? null,
    fractional: money?.fractional ?? false,
    date,
    ...(time ? { time } : {}),
    ...(davivienda ? { bank: 'Davivienda' as const } : {}),
    ...(/\bnequi\b/i.test(destination?.[1] ?? '') ? { destinationBank: 'Nequi' as const } : {}),
    description,
    type: /(?:envio|transferencia|pago) recibid[oa]|recibiste plata|te enviaron/i.test(clean) ? 'income' : 'expense',
  };
}

@Injectable({ providedIn: 'root' })
export class SharedReceiptService {
  private readonly router = inject(Router);
  private readonly pending = signal<SharedReceipt[]>([]);
  readonly receipt = computed(() => this.pending()[0] ?? null);
  readonly pickerError = signal('');

  async pickImages(): Promise<void> {
    this.pickerError.set('');
    try {
      await plugin.pickImages();
    } catch {
      this.pickerError.set('No se pudo abrir el selector de fotos.');
    }
  }

  constructor() {
    if (Capacitor.getPlatform() !== 'android') return;
    void plugin
      .addListener('receipt', (receipt) => {
        this.pending.update((receipts) => [...receipts, receipt]);
        void this.router.navigateByUrl('/tabs/tab1');
      })
      .catch(() => {
        console.warn('MyPocket: no se pudo iniciar la recepción de comprobantes.');
      });
  }

  clear(): void {
    this.pending.update((receipts) => receipts.slice(1));
  }
}
