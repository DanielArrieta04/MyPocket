import { DOCUMENT } from '@angular/common';
import { computed, inject, Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class DiagnosticPreferencesService {
  private readonly storage = inject(DOCUMENT).defaultView?.localStorage;
  private readonly diagnostics = signal(this.storage?.getItem('mypocket.showDiagnostics') === 'true');
  private readonly listenerWarnings = signal(this.storage?.getItem('mypocket.showListenerWarnings') !== 'false');
  readonly developerMode = signal(false);
  readonly showDiagnostics = computed(() => this.developerMode() && this.diagnostics());
  readonly showListenerWarnings = this.listenerWarnings.asReadonly();

  setShowDiagnostics(value: boolean): void {
    this.diagnostics.set(value);
    this.storage?.setItem('mypocket.showDiagnostics', String(value));
  }

  setShowListenerWarnings(value: boolean): void {
    this.listenerWarnings.set(value);
    this.storage?.setItem('mypocket.showListenerWarnings', String(value));
  }
}
