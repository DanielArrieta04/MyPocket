import { DOCUMENT } from '@angular/common';
import type { ElementRef } from '@angular/core';
import { afterNextRender, Component, DestroyRef, HostListener, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { IonButton } from '@ionic/angular';

import { OnboardingService } from '../core/services/onboarding.service';

const HOME = '/tabs/tab1';
const STEPS = [
  {
    route: HOME,
    target: 'balance',
    title: 'Saldo disponible',
    message: 'Aquí ves cuánto tienes entre tus cuentas en MyPocket. Toca el ojo para ocultar los montos.',
  },
  {
    route: HOME,
    target: 'accounts',
    title: 'Mis cuentas',
    message:
      'Toca Nueva cuenta y agrega tu Nequi, banco o efectivo con el saldo de hoy. Empieza con la que más uses.',
  },
  {
    route: HOME,
    target: 'review',
    title: 'Por revisar',
    message: 'Abre un aviso pendiente para confirmar el movimiento o completar los datos que faltan.',
  },
  {
    route: HOME,
    target: 'recent',
    title: 'Actividad reciente',
    message: 'Un resumen rápido de tus últimos movimientos sin entrar al historial.',
  },
  {
    route: HOME,
    target: 'quick',
    title: 'Acciones rápidas',
    message: 'Toca + para anotar un gasto en efectivo o subir el comprobante de un pago.',
  },
  {
    route: '/tabs/history',
    target: 'history',
    title: 'Historial',
    message:
      'En Historial encuentras todos tus movimientos, puedes filtrarlos por cuenta o fecha y tocar cualquiera para editarlo.',
  },
  {
    route: '/tabs/tab2',
    target: 'summary',
    title: 'Resumen',
    message: 'Elige un mes para ver cuánto ingresó, cuánto gastaste y la diferencia. Mover plata entre tus cuentas no cuenta como gasto.',
  },
  {
    route: '/tabs/settings',
    target: 'settings',
    title: 'Ajustes',
    message:
      'Desde Ajustes personalizas categorías, gastos recurrentes, el color de la app y el bloqueo con huella o PIN.',
  },
];

interface Spotlight {
  left: number;
  top: number;
  width: number;
  height: number;
  cardTop: number;
  arrowX: number;
  below: boolean;
}

@Component({
  selector: 'app-tour-overlay',
  imports: [IonButton],
  templateUrl: './tour-overlay.component.html',
  styleUrl: './tour-overlay.component.scss',
})
export class TourOverlayComponent {
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly guide = inject(OnboardingService);
  private readonly destroy = inject(DestroyRef);
  private readonly card = viewChild<ElementRef<HTMLElement>>('card');
  private targets: HTMLElement[] = [];
  private openedChart: HTMLDetailsElement | null = null;
  readonly steps = STEPS;
  readonly index = signal(0);
  readonly busy = signal(true);
  readonly spotlight = signal<Spotlight | null>(null);

  constructor() {
    afterNextRender(() => void this.goTo(0));
    this.destroy.onDestroy(() => {
      if (this.openedChart) this.openedChart.open = false;
    });
  }

  async next(): Promise<void> {
    if (this.busy()) return;
    if (this.index() + 1 === STEPS.length) {
      await this.finish();
    } else {
      await this.goTo(this.index() + 1);
    }
  }

  @HostListener('keydown.escape')
  async finish(): Promise<void> {
    this.busy.set(true);
    try {
      await this.router.navigateByUrl(HOME, { replaceUrl: true });
      const scroll = this.document.querySelector('app-tab1:not(.ion-page-hidden) > ion-content');
      if (scroll instanceof HTMLElement && 'scrollToTop' in scroll) {
        await (scroll as HTMLIonContentElement).scrollToTop(0);
      }
    } finally {
      if (!this.destroy.destroyed) this.guide.complete();
    }
  }

  @HostListener('window:resize')
  updateSpotlight(): void {
    const window = this.document.defaultView;
    const card = this.card()?.nativeElement;
    if (window) this.targets = this.findTargets(STEPS[this.index()].target, window);
    const first = this.targets[0];
    if (!window || !card || !first) {
      this.spotlight.set(null);
      return;
    }
    const rects = this.targets.filter((node) => node.isConnected).map((node) => node.getBoundingClientRect());
    if (!rects.length) return;
    const clipping = first.closest('ion-content')?.getBoundingClientRect();
    const screenWidth = window.innerWidth;
    const screenHeight = window.innerHeight;
    const gutter = 12;
    const gap = 13;
    const cardHeight = card.offsetHeight;
    const maxHole = Math.max(64, Math.min(screenHeight * 0.48, screenHeight - cardHeight - 48));
    const left = Math.max(4, Math.min(...rects.map((rect) => rect.left)) - 6);
    const right = Math.min(screenWidth - 4, Math.max(...rects.map((rect) => rect.right)) + 6);
    const top = Math.max(4, clipping?.top ?? 0, Math.min(...rects.map((rect) => rect.top)) - 6);
    const bottom = Math.min(
      screenHeight - 4,
      clipping?.bottom ?? screenHeight,
      Math.max(...rects.map((rect) => rect.bottom)) + 6,
      top + maxHole,
    );
    if (bottom <= top || right <= left) {
      this.spotlight.set(null);
      return;
    }

    const below = bottom + gap + cardHeight + gutter <= screenHeight || top < screenHeight - bottom;
    const cardTop = Math.max(
      gutter,
      Math.min(below ? bottom + gap : top - gap - cardHeight, screenHeight - cardHeight - gutter),
    );
    const cardRect = card.getBoundingClientRect();
    const arrowX = Math.max(16, Math.min((left + right) / 2 - cardRect.left, cardRect.width - 16));
    this.spotlight.set({ left, top, width: right - left, height: bottom - top, cardTop, arrowX, below });
  }

  private async goTo(index: number): Promise<void> {
    if (this.openedChart) {
      this.openedChart.open = false;
      this.openedChart = null;
    }
    this.busy.set(true);
    this.spotlight.set(null);
    this.targets = [];
    this.index.set(index);
    const step = STEPS[index];
    const window = this.document.defaultView;
    if (!window) return;
    try {
      if (this.router.url !== step.route) await this.router.navigateByUrl(step.route, { replaceUrl: true });
      const deadline = window.performance.now() + 2400;
      while (!this.destroy.destroyed && window.performance.now() < deadline) {
        this.targets = this.findTargets(step.target, window);
        if (this.targets.length) break;
        await this.frame(window);
      }
      if (this.destroy.destroyed) return;
      const first = this.targets[0];
      if (!first) return;
      await this.waitForStableTarget(first, window);
      if (this.destroy.destroyed) return;
      this.targets = this.findTargets(step.target, window);
      if (step.target === 'summary') {
        const summary = this.targets.find((node) => node.hasAttribute('data-tour-chart'));
        const details = summary?.closest('details');
        if (details && !details.open) {
          this.openedChart = details;
          summary?.click();
        }
      }
      const current = this.targets[0] ?? first;
      current.scrollIntoView({
        block: current.getBoundingClientRect().height > window.innerHeight * 0.38 ? 'start' : 'center',
        inline: 'nearest',
        behavior: 'instant',
      });
      await this.frame(window);
      await this.frame(window);
      const measureDeadline = window.performance.now() + 750;
      while (!this.destroy.destroyed) {
        this.updateSpotlight();
        if (this.spotlight() || window.performance.now() >= measureDeadline) break;
        await this.frame(window);
      }
    } finally {
      if (!this.destroy.destroyed) {
        this.busy.set(false);
        this.card()?.nativeElement.focus({ preventScroll: true });
      }
    }
  }

  private frame(window: Window): Promise<void> {
    return new Promise((resolve) => window.requestAnimationFrame(() => resolve()));
  }

  private findTargets(target: string, window: Window): HTMLElement[] {
    return Array.from(this.document.querySelectorAll<HTMLElement>(`[data-tour="${target}"]`)).filter(
      (node) =>
        !node.closest('.ion-page-hidden') &&
        node.getBoundingClientRect().height > 0 &&
        window.getComputedStyle(node).visibility !== 'hidden',
    );
  }

  private async waitForStableTarget(target: HTMLElement, window: Window): Promise<void> {
    const deadline = window.performance.now() + 750;
    let previous = target.getBoundingClientRect();
    let stableFrames = 0;
    while (!this.destroy.destroyed && target.isConnected && window.performance.now() < deadline) {
      await this.frame(window);
      const rect = target.getBoundingClientRect();
      if (
        rect.right > 0 &&
        rect.left < window.innerWidth &&
        Math.abs(rect.left - previous.left) < 0.5 &&
        Math.abs(rect.top - previous.top) < 0.5
      ) {
        if (++stableFrames === 3) return;
      } else {
        stableFrames = 0;
      }
      previous = rect;
    }
  }
}
