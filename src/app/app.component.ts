import { Component, inject } from '@angular/core';
import { IonApp, IonRouterOutlet } from '@ionic/angular';

import { DatabaseService } from './core/database/database.service';
import { AppearanceService } from './core/services/appearance.service';
import { BankAlertsService } from './core/services/bank-alerts.service';
import { QuickMovementService } from './core/services/quick-movement.service';
import { SharedReceiptService } from './core/services/shared-receipt.service';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  imports: [IonApp, IonRouterOutlet],
})
export class AppComponent {
  private readonly databaseService = inject(DatabaseService);

  constructor() {
    inject(AppearanceService);
    inject(BankAlertsService);
    inject(QuickMovementService);
    inject(SharedReceiptService);
    this.databaseService.initialize().catch((error) => {
      console.error('MyPocket: Error de base de datos', error);
    });
  }
}
