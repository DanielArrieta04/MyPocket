import { Component, EnvironmentInjector, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationStart, Router, RouterLink } from '@angular/router';
import { IonTabs, IonTabBar, IonTabButton, IonIcon, IonLabel } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  addOutline,
  arrowDownOutline,
  arrowUpOutline,
  documentOutline,
  barChartOutline,
  checkmarkCircleOutline,
  homeOutline,
  listOutline,
  settingsOutline,
} from 'ionicons/icons';

import { AppearanceService } from '../core/services/appearance.service';
import { MovementFeedbackService } from '../core/services/movement-feedback.service';
import { QuickMovementService } from '../core/services/quick-movement.service';
import { SharedReceiptService } from '../core/services/shared-receipt.service';

@Component({
  selector: 'app-tabs',
  templateUrl: 'tabs.page.html',
  styleUrls: ['tabs.page.scss', 'tabs.quick-actions.scss'],
  imports: [IonTabs, IonTabBar, IonTabButton, IonIcon, IonLabel, RouterLink],
})
export class TabsPage {
  public environmentInjector = inject(EnvironmentInjector);
  readonly feedback = inject(MovementFeedbackService);
  readonly quickMovement = inject(QuickMovementService);
  private readonly receipts = inject(SharedReceiptService);
  readonly menuOpen = signal(false);
  readonly quickError = signal('');
  readonly addIcon = addOutline;
  readonly quickActions = [
    { id: 'expense', icon: arrowUpOutline, label: 'Nuevo Gasto' },
    { id: 'receipt', icon: documentOutline, label: 'Subir Comprobante' },
    { id: 'income', icon: arrowDownOutline, label: 'Nuevo Ingreso' },
  ] as const;
  readonly appearance = inject(AppearanceService);
  readonly confirmationIcon = checkmarkCircleOutline;

  constructor() {
    inject(Router)
      .events.pipe(takeUntilDestroyed())
      .subscribe((event) => {
        if (event instanceof NavigationStart) this.menuOpen.set(false);
      });
    addIcons({ barChartOutline, homeOutline, listOutline, settingsOutline });
  }
  async runAction(action: 'expense' | 'income' | 'receipt'): Promise<void> {
    this.menuOpen.set(false);
    this.quickError.set('');
    try {
      if (action === 'receipt') {
        await this.receipts.pickImages();
        this.quickError.set(this.receipts.pickerError());
      } else {
        await this.quickMovement.start(action);
      }
    } catch {
      this.quickError.set('No se pudo abrir el formulario.');
    }
  }
}
