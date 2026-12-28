import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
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

import { AppearanceService } from '../core/services/appearance.service';
import { DiagnosticPreferencesService } from '../core/services/diagnostic-preferences.service';

@Component({
  selector: 'app-settings',
  imports: [IonSelect, IonSelectOption, RouterLink, IonContent, IonHeader, IonIcon, IonTitle, IonToolbar, IonToggle],
  templateUrl: './settings.page.html',
  styleUrl: './settings.page.scss',
})
export class SettingsPage {
  readonly appearance = inject(AppearanceService);
  readonly diagnostics = inject(DiagnosticPreferencesService);
  readonly categoriesIcon = gridOutline;
  readonly recurringIcon = repeatOutline;
  readonly backupIcon = cloudUploadOutline;
  readonly chevronIcon = chevronForwardOutline;

  changeTheme(value: string): void {
    if (value === 'system' || value === 'light' || value === 'dark') this.appearance.setTheme(value);
  }

  changeAccent(value: string): void {
    if (value === 'jade' || value === 'blue' || value === 'plum') this.appearance.setAccent(value);
  }
}
