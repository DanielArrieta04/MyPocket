import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent, IonHeader, IonItem, IonLabel, IonList, IonTitle, IonToolbar } from '@ionic/angular';

import { AppearanceService } from '../core/services/appearance.service';

@Component({
  selector: 'app-settings',
  imports: [RouterLink, IonContent, IonHeader, IonItem, IonLabel, IonList, IonTitle, IonToolbar],
  template: `
    <ion-header><ion-toolbar><ion-title>Ajustes</ion-title></ion-toolbar></ion-header>
    <ion-content class="ion-padding">
      <ion-list inset="true">
        <ion-item routerLink="/tabs/categories" detail="true"><ion-label>Categorías</ion-label></ion-item>
        <ion-item routerLink="/tabs/tab3" detail="true"><ion-label>Movimientos recurrentes</ion-label></ion-item>
        <ion-item routerLink="/tabs/backup" detail="true"><ion-label>Copia de seguridad</ion-label></ion-item>
      </ion-list>
      <section class="appearance" aria-labelledby="appearance-title">
        <h2 id="appearance-title">Apariencia</h2>
        <label for="app-theme">Tema</label>
        <select #theme id="app-theme" [value]="appearance.theme()" (change)="changeTheme(theme.value)">
          <option value="system">Sistema</option><option value="light">Claro</option><option value="dark">Oscuro</option>
        </select>
        <label for="app-accent">Color de acento</label>
        <select #accent id="app-accent" [value]="appearance.accent()" (change)="changeAccent(accent.value)">
          <option value="jade">Jade</option><option value="blue">Azul</option><option value="plum">Ciruela</option>
        </select>
      </section>
    </ion-content>
  `,
  styles: `
    ion-list, .appearance { max-width: 36rem; margin-inline: auto; }
    .appearance { display: grid; gap: 0.65rem; padding: 1rem; }
    h2 { font-size: 1.15rem; margin: 0 0 0.25rem; }
    select {
      min-height: 48px; padding: 0.65rem; border: 1px solid var(--pocket-divider);
      border-radius: 0.75rem; background: var(--pocket-surface); color: inherit;
    }
  `,
})
export class SettingsPage {
  readonly appearance = inject(AppearanceService);

  changeTheme(value: string): void {
    if (value === 'system' || value === 'light' || value === 'dark') this.appearance.setTheme(value);
  }

  changeAccent(value: string): void {
    if (value === 'jade' || value === 'blue' || value === 'plum') this.appearance.setAccent(value);
  }
}
