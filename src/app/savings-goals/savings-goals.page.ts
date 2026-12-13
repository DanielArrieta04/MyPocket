import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonTitle, IonToolbar } from '@ionic/angular';

import { copCurrency } from '../core/models/currency';
import { SavingsGoalService } from '../core/services/savings-goal.service';
import type { SavingsGoal } from '../core/services/savings-goal.service';

@Component({
  selector: 'app-savings-goals',
  templateUrl: './savings-goals.page.html',
  styleUrls: ['./savings-goals.page.scss'],
  imports: [FormsModule, IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonTitle, IonToolbar],
})
export class SavingsGoalsPage {
  private readonly service = inject(SavingsGoalService);
  readonly goals = signal<SavingsGoal[]>([]);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly currency = copCurrency;
  readonly percent = new Intl.NumberFormat('es-CO', { style: 'percent', maximumFractionDigits: 1 });

  editingId: string | null = null;
  name = '';
  target: number | null = null;
  saved: number | null = 0;

  async ionViewWillEnter(): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    try {
      this.goals.set(await this.service.getAll());
    } catch {
      this.error.set('No se pudieron cargar las metas.');
    } finally {
      this.busy.set(false);
    }
  }

  edit(goal: SavingsGoal): void {
    this.editingId = goal.id;
    this.name = goal.name;
    this.target = goal.target;
    this.saved = goal.saved;
    this.error.set('');
  }

  reset(): void {
    this.editingId = null;
    this.name = '';
    this.target = null;
    this.saved = 0;
    this.error.set('');
  }

  async save(): Promise<void> {
    if (this.busy()) return;
    const goal = {
      id: this.editingId ?? crypto.randomUUID(),
      name: this.name.trim(),
      target: this.target ?? 0,
      saved: this.saved ?? 0,
    };
    this.busy.set(true);
    this.error.set('');
    try {
      await this.service.save(goal);
      this.goals.update((goals) =>
        [...goals.filter((item) => item.id !== goal.id), goal].sort((a, b) => a.name.localeCompare(b.name, 'es')),
      );
      this.reset();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'No se pudo guardar la meta.');
    } finally {
      this.busy.set(false);
    }
  }
}
