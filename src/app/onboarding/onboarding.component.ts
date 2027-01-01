import { Component, DestroyRef, ElementRef, inject, signal } from '@angular/core';
import { App } from '@capacitor/app';
import { IonButton, IonContent, IonIcon } from '@ionic/angular';
import {
  checkmarkOutline,
  flashOutline,
  keyOutline,
  notificationsOutline,
  shieldCheckmarkOutline,
  walletOutline,
} from 'ionicons/icons';

import { BankAlertsService } from '../core/services/bank-alerts.service';
import { OnboardingService } from '../core/services/onboarding.service';

@Component({
  selector: 'app-onboarding',
  imports: [IonButton, IonContent, IonIcon],
  templateUrl: './onboarding.component.html',
  styleUrl: './onboarding.component.scss',
})
export class OnboardingComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly guide = inject(OnboardingService);
  readonly bank = inject(BankAlertsService);
  readonly step = signal(1);
  readonly leaving = signal(false);
  readonly walletIcon = walletOutline;
  readonly notificationIcon = notificationsOutline;
  readonly checkIcon = checkmarkOutline;
  readonly benefits = [
    { label: 'Privado en tu dispositivo', icon: shieldCheckmarkOutline },
    { label: 'Sin claves bancarias', icon: keyOutline },
    { label: 'Control al instante', icon: flashOutline },
  ];

  constructor() {
    if (!this.bank.supported) return;
    const destroy = inject(DestroyRef);
    const listener = App.addListener('appStateChange', ({ isActive }) => {
      if (isActive && this.step() === 2) void this.bank.refresh();
    }).catch(() => undefined);
    destroy.onDestroy(() => void listener.then((handle) => handle?.remove()).catch(() => {}));
  }

  showPermissions(): void {
    this.step.set(2);
    void this.bank.refresh();
  }

  async explore(showTour = false): Promise<void> {
    if (this.leaving()) return;
    this.leaving.set(true);
    const element = this.host.nativeElement;
    if (!element.ownerDocument.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      await element
        .animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: 250,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: 'forwards',
        })
        .finished.catch(() => {});
    }
    if (!element.isConnected) return;
    if (showTour) {
      this.guide.startTour();
    } else {
      this.guide.complete();
    }
  }
}
