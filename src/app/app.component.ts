import { DOCUMENT } from '@angular/common';
import type { ElementRef } from '@angular/core';
import {
  afterNextRender,
  Component,
  computed,
  effect,
  inject,
  NgZone,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { SplashScreen } from '@capacitor/splash-screen';
import { IonApp, IonButton, IonIcon, IonRouterOutlet } from '@ionic/angular';
import { lockClosedOutline } from 'ionicons/icons';

import { DatabaseService } from './core/database/database.service';
import { AppLockService } from './core/services/app-lock.service';
import { AppearanceService } from './core/services/appearance.service';
import { BankAlertsService } from './core/services/bank-alerts.service';
import { OnboardingService } from './core/services/onboarding.service';
import { QuickMovementService } from './core/services/quick-movement.service';
import { SharedReceiptService } from './core/services/shared-receipt.service';
import { OnboardingComponent } from './onboarding/onboarding.component';
import { TourOverlayComponent } from './onboarding/tour-overlay.component';

const INTRO_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';
const INTRO_HOLD = 1500;
const INTRO_FLIGHT = 650;
const INTRO_REVEAL_DELAY = 400;

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  styleUrl: 'app.component.scss',
  imports: [IonApp, IonButton, IonIcon, IonRouterOutlet, OnboardingComponent, TourOverlayComponent],
})
export class AppComponent {
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly ngZone = inject(NgZone);
  readonly quickMovement = inject(QuickMovementService);
  readonly lock = inject(AppLockService);
  readonly guide = inject(OnboardingService);
  readonly lockIcon = lockClosedOutline;
  readonly splash = signal(true);
  readonly showGuide = computed(
    () => !this.splash() && !this.lock.covered() && !this.quickMovement.floating() && this.guide.mode() !== 'closed',
  );
  readonly introRevealing = signal(false);
  private readonly launchBackground = viewChild<ElementRef<HTMLElement>>('launchBackground');

  constructor() {
    inject(AppearanceService);
    inject(BankAlertsService);
    inject(SharedReceiptService);
    const databaseReady = inject(DatabaseService)
      .initialize()
      .then(() => true)
      .catch((error) => {
        console.error('MyPocket: Error de base de datos', error);
        return false;
      });
    afterNextRender(() => {
      void this.ngZone.runOutsideAngular(() => this.startIntro(databaseReady));
    });
    effect(() => {
      if (!this.splash() && this.lock.active() && this.lock.locked()) {
        untracked(() => void this.lock.unlockAutomatically());
      }
    });
  }

  private isHome(): boolean {
    return this.router.url.startsWith('/tabs/tab1') && !this.quickMovement.floating();
  }

  private nextFrame(window: Window): Promise<void> {
    return new Promise((resolve) => window.requestAnimationFrame(() => resolve()));
  }

  private async findMark(window: Window): Promise<HTMLElement | null> {
    const deadline = window.performance.now() + 1500;
    do {
      if (this.quickMovement.floating() || (this.router.navigated && !this.isHome())) return null;
      const mark = this.document.querySelector<HTMLElement>('app-tab1 [data-pocket-brand]');
      if (mark && (mark.shadowRoot?.querySelector('svg') || mark.querySelector('svg'))) return mark;
      await this.nextFrame(window);
    } while (window.performance.now() < deadline);
    return null;
  }

  private async startIntro(databaseReady: Promise<boolean>): Promise<void> {
    const window = this.document.defaultView;
    let mark: HTMLElement | null = null;
    let anchor: HTMLElement | null = null;
    let motion: Animation | undefined;
    try {
      if (!window) return;
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      mark = reduceMotion ? null : await this.findMark(window);
      anchor = mark?.parentElement ?? null;
      const app = anchor?.closest('ion-app');
      const home = anchor?.closest('app-tab1');
      if (mark && app) {
        mark.classList.add('intro-mark-flight');
        app.append(mark);
      }
      await this.nextFrame(window);
      await this.nextFrame(window);
      if (Capacitor.isNativePlatform()) {
        await SplashScreen.hide({ fadeOutDuration: 0 }).catch(() => {});
      }

      if (!mark || !anchor || !app || !home || !this.isHome()) return;
      const hold = new Promise<void>((resolve) => window.setTimeout(resolve, INTRO_HOLD));
      const [ready] = await Promise.all([databaseReady, hold]);
      if (!ready) return;
      const deadline = window.performance.now() + 1500;
      while (!anchor.hasAttribute('data-launch-ready') && this.isHome() && window.performance.now() < deadline) {
        await this.nextFrame(window);
      }
      if (!anchor.hasAttribute('data-launch-ready') || !anchor.isConnected || !this.isHome()) return;

      const from = mark.getBoundingClientRect();
      const to = anchor.getBoundingClientRect();
      if (!from.width || !to.width) return;
      const x = to.left + (to.width - from.width) / 2 - from.left;
      const y = to.top + (to.height - from.height) / 2 - from.top;
      this.introRevealing.set(true);
      motion = mark.animate(
        [
          { transform: 'translate3d(0, 0, 0) scale(1)' },
          { transform: `translate3d(${x}px, ${y}px, 0) scale(${to.width / from.width})` },
        ],
        { duration: INTRO_FLIGHT, easing: INTRO_EASING, fill: 'forwards' },
      );
      const reveal = { delay: INTRO_REVEAL_DELAY, duration: 250, easing: INTRO_EASING, fill: 'both' } as const;
      this.launchBackground()?.nativeElement.animate([{ opacity: 1 }, { opacity: 0 }], reveal);
      home.querySelector('[data-pocket-brand-title]')?.animate(
        [
          { transform: 'translate3d(-6px, 0, 0)', opacity: 0 },
          { transform: 'translate3d(0, 0, 0)', opacity: 1 },
        ],
        { ...reveal, fill: 'backwards' },
      );
      home.querySelectorAll('[data-launch-entry]').forEach((section) => {
        section.animate(
          [
            { transform: 'translate3d(0, 16px, 0)', opacity: 0 },
            { transform: 'translate3d(0, 0, 0)', opacity: 1 },
          ],
          { ...reveal, duration: 450, fill: 'backwards' },
        );
      });
      await motion.finished.catch(() => {});
    } finally {
      if (mark && anchor) {
        anchor.append(mark);
        mark.classList.remove('intro-mark-flight');
        motion?.cancel();
      }
      this.splash.set(false);
    }
  }
}
