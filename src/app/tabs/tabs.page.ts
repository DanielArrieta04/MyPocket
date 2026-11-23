import { Component, EnvironmentInjector, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonTabs, IonTabBar, IonTabButton, IonIcon, IonLabel } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { barChartOutline, checkmarkCircleOutline, homeOutline, listOutline, settingsOutline } from 'ionicons/icons';

import { copCurrency } from '../core/models/currency';
import { MovementFeedbackService } from '../core/services/movement-feedback.service';

@Component({
  selector: 'app-tabs',
  templateUrl: 'tabs.page.html',
  styleUrls: ['tabs.page.scss'],
  imports: [IonTabs, IonTabBar, IonTabButton, IonIcon, IonLabel, RouterLink],
})
export class TabsPage {
  public environmentInjector = inject(EnvironmentInjector);
  readonly feedback = inject(MovementFeedbackService);
  readonly currency = copCurrency;
  readonly confirmationIcon = checkmarkCircleOutline;

  constructor() {
    addIcons({ barChartOutline, homeOutline, listOutline, settingsOutline });
  }
}
