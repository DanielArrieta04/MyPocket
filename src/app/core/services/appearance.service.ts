import { DOCUMENT } from '@angular/common';
import { inject, Injectable, signal } from '@angular/core';

import { copCurrency } from '../models/currency';

export type Theme = 'system' | 'light' | 'dark';
export type Accent = 'jade' | 'blue' | 'plum';

@Injectable({ providedIn: 'root' })
export class AppearanceService {
  private readonly document = inject(DOCUMENT);
  private readonly browser = this.document.defaultView;
  private readonly scheme = this.browser?.matchMedia?.('(prefers-color-scheme: dark)');
  private readonly selectedTheme = signal<Theme>('system');
  private readonly selectedAccent = signal<Accent>('jade');
  private readonly hiddenAmounts = signal(this.browser?.localStorage.getItem('mypocket.hideAmounts') === 'true');
  readonly amountsHidden = this.hiddenAmounts.asReadonly();
  readonly theme = this.selectedTheme.asReadonly();
  readonly accent = this.selectedAccent.asReadonly();

  constructor() {
    const theme = this.browser?.localStorage.getItem('mypocket.theme');
    const accent = this.browser?.localStorage.getItem('mypocket.accent');
    if (theme === 'light' || theme === 'dark') this.selectedTheme.set(theme);
    if (accent === 'blue' || accent === 'plum') this.selectedAccent.set(accent);
    this.apply();
    this.scheme?.addEventListener('change', () => this.apply());
  }

  toggleAmounts(): void {
    this.hiddenAmounts.update((hidden) => !hidden);
    this.browser?.localStorage.setItem('mypocket.hideAmounts', String(this.amountsHidden()));
  }

  formatAmount(value: number): string {
    return this.amountsHidden() ? '$ ••••••' : copCurrency.format(value);
  }

  setTheme(theme: Theme): void {
    this.selectedTheme.set(theme);
    this.apply();
    this.browser?.localStorage.setItem('mypocket.theme', theme);
  }

  setAccent(accent: Accent): void {
    this.selectedAccent.set(accent);
    this.apply();
    this.browser?.localStorage.setItem('mypocket.accent', accent);
  }

  private apply(): void {
    const theme = this.theme();
    const dark = theme === 'dark' || (theme === 'system' && this.scheme?.matches === true);
    const root = this.document.documentElement;
    root.classList.toggle('ion-palette-dark', dark);
    root.dataset['accent'] = this.accent();
    root.style.colorScheme = dark ? 'dark' : 'light';
  }
}
