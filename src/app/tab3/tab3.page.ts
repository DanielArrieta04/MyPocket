import { formatDate } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonHeader, IonToolbar, IonTitle, IonContent } from '@ionic/angular';

import { copCurrency } from '../core/models/currency';
import type { RecurringMovement } from '../core/models/recurring-movement.model';
import { RecurringMovementService } from '../core/services/recurring-movement.service';
import { FinanceStore } from '../core/store/finance.store';

@Component({
  selector: 'app-tab3',
  templateUrl: 'tab3.page.html',
  styleUrls: ['tab3.page.scss'],
  imports: [FormsModule, IonHeader, IonToolbar, IonTitle, IonContent],
})
export class Tab3Page {
  private readonly finance = inject(FinanceStore);
  private readonly recurring = inject(RecurringMovementService);
  readonly accounts = this.finance.accounts;
  readonly categories = this.finance.categories;
  readonly rules = signal<RecurringMovement[]>([]);
  readonly today = signal(this.currentDate());
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly currency = copCurrency;

  description = '';
  type: RecurringMovement['type'] = 'expense';
  accountId = '';
  categoryId = '';
  frequency: RecurringMovement['frequency'] = 'monthly';
  startDate = this.today();
  amount: number | null = null;
  confirmationAmounts: Record<string, number | null> = {};
  editing: RecurringMovement | null = null;
  resumingId: string | null = null;
  resumeDate = '';

  private currentDate(): string {
    return formatDate(new Date(), 'yyyy-MM-dd', 'en-US');
  }

  async ionViewWillEnter(): Promise<void> {
    this.today.set(this.currentDate());
    this.loading.set(true);
    this.error.set('');
    try {
      const [, rules] = await Promise.all([this.finance.load(), this.recurring.getAll()]);
      this.rules.set(rules);
    } catch {
      this.error.set('No se pudieron cargar los movimientos recurrentes.');
    } finally {
      this.loading.set(false);
    }
  }

  edit(rule: RecurringMovement, form: HTMLElement): void {
    this.editing = rule;
    this.description = rule.description;
    this.type = rule.type;
    this.accountId = rule.accountId;
    this.categoryId = rule.categoryId ?? '';
    this.frequency = rule.frequency;
    this.startDate = rule.nextDate;
    this.amount = rule.amount;
    form.scrollIntoView();
  }

  cancelEdit(): void {
    this.editing = null;
    this.description = '';
    this.amount = null;
    this.startDate = this.currentDate();
    this.categoryId = '';
  }

  startResume(rule: RecurringMovement): void {
    this.resumingId = rule.id;
    this.resumeDate = this.currentDate();
  }

  async save(): Promise<void> {
    await this.run(async () => {
      await this.recurring.save({
        description: this.description, type: this.type, accountId: this.accountId,
        categoryId: this.categoryId || null, frequency: this.frequency,
        startDate: this.startDate, amount: this.amount ?? 0,
      }, this.editing ?? undefined);
      this.cancelEdit();
    });
  }

  async pause(rule: RecurringMovement): Promise<void> {
    await this.run(() => this.recurring.pause(rule.id));
  }

  async resume(rule: RecurringMovement): Promise<void> {
    if (!this.resumeDate || this.resumeDate < this.currentDate()) {
      this.error.set('Elige hoy o una fecha futura.');
      return;
    }
    await this.run(async () => {
      await this.recurring.resume(rule.id, this.resumeDate);
      this.resumingId = null;
    });
  }

  async skip(rule: RecurringMovement): Promise<void> {
    await this.run(async () => {
      await this.recurring.skip(rule);
      delete this.confirmationAmounts[rule.id];
    });
  }

  private async run(action: () => Promise<void>): Promise<void> {
    if (this.loading() || this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    try {
      await action();
      this.rules.set(await this.recurring.getAll());
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'No se pudo guardar la programación.');
    } finally {
      this.saving.set(false);
    }
  }

  async confirm(rule: RecurringMovement): Promise<void> {
    if (rule.paused || rule.nextDate > this.currentDate()) return;
    await this.run(async () => {
      const amount = this.confirmationAmounts[rule.id] === undefined
        ? rule.amount : this.confirmationAmounts[rule.id] ?? 0;
      await this.finance.confirmRecurring(rule, amount);
      delete this.confirmationAmounts[rule.id];
    });
  }
}
