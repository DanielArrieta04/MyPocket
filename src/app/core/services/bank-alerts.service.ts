import { inject, Injectable, signal } from '@angular/core';
import { Capacitor, registerPlugin } from '@capacitor/core';

import { FinanceStore } from '../store/finance.store';

export interface BankDraft {
  id: string;
  amount: number | null;
  direction: 'income' | 'expense';
  postedAt: number;
  bank?: 'Nequi' | 'Nu' | 'Davivienda';
  description?: string;
  displayedAmount?: string;
  breb?: boolean;
}

export function mayBeFromDavivienda(draft: BankDraft, loginAt: number): boolean {
  const elapsed = draft.postedAt - loginAt;
  return (
    loginAt > 0 &&
    draft.direction === 'income' &&
    draft.amount !== null &&
    (draft.breb === true || draft.bank === 'Nu') &&
    elapsed >= 0 &&
    elapsed <= 3 * 60 * 1000
  );
}

const TRANSFER_WINDOW = 2 * 60 * 1000;

export function suggestNequiToNu(drafts: BankDraft[]): Map<string, BankDraft> {
  const incoming = drafts.filter((draft) => draft.bank === 'Nu' && draft.direction === 'income');
  const outgoing = drafts.filter((draft) => (draft.bank ?? 'Nequi') === 'Nequi' && draft.direction === 'expense');
  const matches = (from: BankDraft, to: BankDraft) =>
    from.amount !== null && from.amount === to.amount && Math.abs(from.postedAt - to.postedAt) <= TRANSFER_WINDOW;

  const suggestions = new Map<string, BankDraft>();
  for (const to of incoming) {
    const candidates = outgoing.filter((from) => matches(from, to));
    if (candidates.length !== 1) continue;
    const [from] = candidates;
    if (incoming.filter((draft) => matches(from, draft)).length === 1) suggestions.set(to.id, from);
  }
  return suggestions;
}

interface ListenerStatus {
  enabled: boolean;
  connected: boolean;
  state: 'active' | 'permission-required' | 'disconnected';
}

interface UnrecognizedAlert {
  id: string;
  bank: string;
  title: string;
  body: string;
  postedAt: number;
}

const plugin = registerPlugin<{
  getListenerStatus(): Promise<ListenerStatus>;
  getUnrecognized(): Promise<{ items: UnrecognizedAlert[] }>;
  clearUnrecognized(): Promise<void>;
  status(): Promise<
    ListenerStatus & {
      incomeNotifications?: boolean;
      drafts: BankDraft[];
      daviviendaLoginAt: number;
    }
  >;
  enableIncomeNotifications(): Promise<void>;
  openSettings(): Promise<void>;
  openAppSettings(): Promise<void>;
  dismiss(options: { id: string }): Promise<void>;
  addListener(event: 'changed' | 'ledgerChanged', listener: () => void): Promise<unknown>;
}>('BankAlerts');

@Injectable({ providedIn: 'root' })
export class BankAlertsService {
  private readonly finance = inject(FinanceStore);
  readonly supported = Capacitor.getPlatform() === 'android';
  readonly enabled = signal(false);
  readonly listenerStatus = signal<ListenerStatus | null>(null);
  readonly unrecognized = signal<UnrecognizedAlert[]>([]);
  readonly incomeNotifications = signal(false);
  readonly drafts = signal<BankDraft[]>([]);
  readonly daviviendaLoginAt = signal(0);
  readonly error = signal('');
  private refreshVersion = 0;

  constructor() {
    if (!this.supported) return;
    void plugin
      .addListener('changed', () => void this.refresh())
      .catch(() => {
        this.error.set('No se pudieron actualizar los avisos automáticamente.');
      });
    void plugin
      .addListener('ledgerChanged', () => {
        void this.finance.refreshMovements().catch(() => {
          this.error.set('No se pudo actualizar el historial.');
        });
      })
      .catch(() => {
        this.error.set('No se pudieron conectar los movimientos automáticos.');
      });
  }

  async refresh(): Promise<void> {
    if (!this.supported) return;
    const version = ++this.refreshVersion;
    try {
      const { enabled, connected, state, incomeNotifications, drafts, daviviendaLoginAt } = await plugin.status();
      if (version !== this.refreshVersion) return;
      this.enabled.set(enabled);
      this.listenerStatus.set({ enabled, connected, state });
      this.incomeNotifications.set(incomeNotifications === true);
      this.daviviendaLoginAt.set(daviviendaLoginAt);
      this.drafts.set(drafts.sort((left, right) => right.postedAt - left.postedAt));
      this.error.set('');
    } catch {
      if (version === this.refreshVersion) this.error.set('No se pudieron cargar los avisos.');
    }
  }

  async loadUnrecognized(): Promise<void> {
    try {
      const { items } = await plugin.getUnrecognized();
      this.unrecognized.set(items);
    } catch {
      this.error.set('No se pudo leer el diagnóstico de avisos.');
    }
  }

  async clearUnrecognized(): Promise<void> {
    try {
      await plugin.clearUnrecognized();
      this.unrecognized.set([]);
    } catch {
      this.error.set('No se pudo borrar el diagnóstico de avisos.');
    }
  }

  async openSettings(): Promise<void> {
    try {
      await plugin.openSettings();
    } catch {
      this.error.set('No se pudo abrir el acceso a notificaciones.');
    }
  }

  async openAppSettings(): Promise<void> {
    try {
      await plugin.openAppSettings();
    } catch {
      this.error.set('Abre Ajustes del teléfono, busca MyPocket en Aplicaciones y entra a Batería.');
    }
  }

  async enableIncomeNotifications(): Promise<void> {
    try {
      await plugin.enableIncomeNotifications();
      await this.refresh();
    } catch {
      this.error.set('No se pudieron activar las notificaciones de ingresos.');
    }
  }

  async dismiss(id: string): Promise<void> {
    await plugin.dismiss({ id });
    await this.refresh();
  }
}
