import { DOCUMENT } from '@angular/common';
import type { ElementRef } from '@angular/core';
import { Component, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { IonApp, IonIcon, IonRouterOutlet } from '@ionic/angular';
import { walletOutline } from 'ionicons/icons';

import { DatabaseService } from './core/database/database.service';
import { AppearanceService } from './core/services/appearance.service';
import { BankAlertsService } from './core/services/bank-alerts.service';
import { QuickMovementService } from './core/services/quick-movement.service';
import { SharedReceiptService } from './core/services/shared-receipt.service';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  styleUrl: 'app.component.scss',
  imports: [IonApp, IonIcon, IonRouterOutlet],
})
export class AppComponent {
  private readonly databaseService = inject(DatabaseService);

  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  readonly quickMovement = inject(QuickMovementService);
  readonly splash = signal(true);
  readonly brandIcon = walletOutline;
  private readonly launch = viewChild<ElementRef<HTMLElement>>('launch');

  constructor() {
    inject(AppearanceService);
    inject(BankAlertsService);
    inject(SharedReceiptService);
    void this.databaseService
      .initialize()
      .then(() => this.finishSplash())
      .catch((error) => {
        this.splash.set(false);
        console.error('MyPocket: Error de base de datos', error);
      });
  }

  private async finishSplash(): Promise<void> {
    const window = this.document.defaultView;
    try {
      if (!window || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const deadline = window.performance.now() + 400;
      let target: HTMLElement | null;
      do {
        await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));
        if (this.quickMovement.floating()) return;
        if (this.router.navigated && !this.router.url.startsWith('/tabs/tab1')) return;
        target = this.document.querySelector('ion-router-outlet .ion-page:not(.ion-page-hidden) [data-pocket-brand]');
      } while (!target && window.performance.now() < deadline);

      const launch = this.launch()?.nativeElement;
      const mark = launch?.querySelector('ion-icon');
      if (!launch || !mark || !target || typeof mark.animate !== 'function') return;
      const from = mark.getBoundingClientRect();
      const to = target.getBoundingClientRect();
      if (!from.width || !to.width) return;
      const x = to.left + to.width / 2 - from.left - from.width / 2;
      const y = to.top + to.height / 2 - from.top - from.height / 2;
      const motion = mark.animate(
        [{ transform: 'none' }, { transform: `translate(${x}px, ${y}px) scale(${to.width / from.width})` }],
        { duration: 320, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' },
      );
      launch.querySelector('.launch-background')?.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 320,
        fill: 'forwards',
      });
      target.classList.add('pocket-brand-in-flight');
      try {
        await motion.finished;
      } finally {
        target.classList.remove('pocket-brand-in-flight');
      }
    } finally {
      this.splash.set(false);
    }
  }
}
