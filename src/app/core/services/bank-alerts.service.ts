import { Injectable, signal } from '@angular/core';
import { Capacitor, registerPlugin } from '@capacitor/core';

export interface BankDraft {
  id: string;
  amount: number | null;
  direction: 'income' | 'expense';
  postedAt: number;
}

const plugin = registerPlugin<{
  status(): Promise<{ enabled: boolean; drafts: BankDraft[] }>;
  openSettings(): Promise<void>;
  dismiss(options: { id: string }): Promise<void>;
  addListener(event: 'changed', listener: () => void): Promise<unknown>;
}>('BankAlerts');

@Injectable({ providedIn: 'root' })
export class BankAlertsService {
  readonly supported = Capacitor.getPlatform() === 'android';
  readonly enabled = signal(false);
  readonly drafts = signal<BankDraft[]>([]);
  readonly error = signal('');
  private refreshVersion = 0;

  constructor() {
    if (!this.supported) return;
    void plugin.addListener('changed', () => void this.refresh()).catch(() => {
      this.error.set('No se pudieron actualizar los avisos automáticamente.');
    });
  }

  async refresh(): Promise<void> {
    if (!this.supported) return;
    const version = ++this.refreshVersion;
    try {
      const { enabled, drafts } = await plugin.status();
      if (version !== this.refreshVersion) return;
      this.enabled.set(enabled);
      this.drafts.set(drafts.sort((left, right) => right.postedAt - left.postedAt));
      this.error.set('');
    } catch {
      if (version === this.refreshVersion) this.error.set('No se pudieron cargar los avisos.');
    }
  }

  async openSettings(): Promise<void> {
    try {
      await plugin.openSettings();
    } catch {
      this.error.set('No se pudo abrir el acceso a notificaciones.');
    }
  }

  async dismiss(id: string): Promise<void> {
    await plugin.dismiss({ id });
    await this.refresh();
  }
}
