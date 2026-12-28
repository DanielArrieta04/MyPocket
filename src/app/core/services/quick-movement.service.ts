import { DOCUMENT } from '@angular/common';
import { inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

import { FinanceStore } from '../store/finance.store';

const plugin = registerPlugin<{
  addListener(
    event: 'openMovement',
    callback: (request: { floating: boolean; draftId?: string }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(event: 'refreshLedger', callback: () => void): Promise<PluginListenerHandle>;
  finishWindow(options: { saved: boolean }): Promise<void>;
  openFullForm(): Promise<void>;
}>('QuickMovement');

@Injectable({ providedIn: 'root' })
export class QuickMovementService {
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly finance = inject(FinanceStore);
  private readonly requested = signal<{ draftId?: string; type?: 'expense' | 'income' } | null>(null);
  private readonly floatingWindow = signal(false);
  readonly pending = this.requested.asReadonly();
  readonly floating = this.floatingWindow.asReadonly();

  constructor() {
    if (Capacitor.getPlatform() !== 'android') return;
    void plugin
      .addListener('openMovement', ({ floating, draftId }) => {
        this.floatingWindow.set(floating);
        this.document.documentElement.classList.toggle('quick-movement-window', floating);
        void this.router
          .navigateByUrl('/tabs/tab1')
          .then(() => this.requested.set({ draftId }))
          .catch((error) => {
            if (floating) void this.openFullForm();
            else console.warn('MyPocket: no se pudo abrir el registro rápido.', error);
          });
      })
      .catch((error) => console.warn('MyPocket: no se pudo activar el registro rápido.', error));
    void plugin
      .addListener('refreshLedger', () => {
        void this.finance.refreshMovements().catch((error) => {
          console.warn('MyPocket: no se pudo actualizar el historial.', error);
        });
      })
      .catch((error) => console.warn('MyPocket: no se pudo conectar la actualización del historial.', error));
  }

  async start(type: 'expense' | 'income'): Promise<void> {
    await this.router.navigateByUrl('/tabs/tab1');
    this.requested.set({ type });
  }

  consume(): void {
    this.requested.set(null);
  }

  finishWindow(saved: boolean): Promise<void> {
    return plugin.finishWindow({ saved });
  }

  openFullForm(): Promise<void> {
    return plugin.openFullForm();
  }
}
