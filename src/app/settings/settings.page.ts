import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  IonContent,
  IonHeader,
  IonIcon,
  IonTitle,
  IonToolbar,
  IonSelect,
  IonSelectOption,
  IonToggle,
} from '@ionic/angular';
import { chevronForwardOutline, cloudUploadOutline, gridOutline, repeatOutline } from 'ionicons/icons';

import { AppLockService } from '../core/services/app-lock.service';
import { AppearanceService } from '../core/services/appearance.service';
import { BankAlertsService } from '../core/services/bank-alerts.service';
import { DiagnosticPreferencesService } from '../core/services/diagnostic-preferences.service';
import { OnboardingService } from '../core/services/onboarding.service';

@Component({
  selector: 'app-settings',
  imports: [IonSelect, IonSelectOption, RouterLink, IonContent, IonHeader, IonIcon, IonTitle, IonToolbar, IonToggle],
  templateUrl: './settings.page.html',
  styleUrl: './settings.page.scss',
})
export class SettingsPage {
  private readonly router = inject(Router);
  readonly appearance = inject(AppearanceService);
  readonly diagnostics = inject(DiagnosticPreferencesService);
  readonly lock = inject(AppLockService);
  readonly bank = inject(BankAlertsService);
  readonly guide = inject(OnboardingService);
  readonly categoriesIcon = gridOutline;
  readonly recurringIcon = repeatOutline;
  readonly backupIcon = cloudUploadOutline;
  readonly chevronIcon = chevronForwardOutline;
  private titleTaps = 0;

  async replayWelcome(): Promise<void> {
    if (await this.router.navigateByUrl('/tabs/tab1')) this.guide.replayWelcome();
  }

  revealDeveloperMode(): void {
    if (++this.titleTaps === 5) {
      this.diagnostics.developerMode.set(true);
      this.titleTaps = 0;
    }
  }

  async changeDeviceLock(value: boolean, toggle: IonToggle): Promise<void> {
    try {
      await this.lock.setEnabled(value);
    } finally {
      toggle.checked = this.lock.enabled();
    }
  }

  changeTheme(value: string): void {
    if (value === 'system' || value === 'light' || value === 'dark') this.appearance.setTheme(value);
  }

  changeAccent(value: string): void {
    if (value === 'jade' || value === 'blue' || value === 'plum') this.appearance.setAccent(value);
  }
}
