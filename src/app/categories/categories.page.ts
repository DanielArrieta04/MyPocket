import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonTitle,
  IonToolbar,
  IonSelect,
  IonSelectOption,
} from '@ionic/angular';

import type { Category } from '../core/models/category.model';
import { FinanceStore } from '../core/store/finance.store';

@Component({
  selector: 'app-categories',
  templateUrl: './categories.page.html',
  styleUrls: ['./categories.page.scss'],
  imports: [
    IonSelect,
    IonSelectOption,
    FormsModule,
    IonBackButton,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonTitle,
    IonToolbar,
  ],
})
export class CategoriesPage {
  private readonly finance = inject(FinanceStore);
  readonly categories = this.finance.categories;
  readonly loading = this.finance.loading;
  readonly saving = signal(false);
  readonly error = signal('');
  readonly types = [
    { id: 'expense', label: 'Gastos' },
    { id: 'income', label: 'Ingresos' },
  ] as const;

  editing: Category | null = null;
  name = '';
  type: Category['type'] = 'expense';

  async ionViewWillEnter(): Promise<void> {
    this.error.set('');
    try {
      await this.finance.load();
    } catch {
      this.error.set('No se pudieron cargar las categorías.');
    }
  }

  edit(category: Category): void {
    this.editing = category;
    this.name = category.name;
    this.type = category.type;
    this.error.set('');
  }

  cancel(): void {
    this.editing = null;
    this.name = '';
    this.error.set('');
  }

  async save(): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    try {
      await this.finance.saveCategory(this.name, this.type, this.editing?.id);
      this.cancel();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'No se pudo guardar la categoría.');
    } finally {
      this.saving.set(false);
    }
  }

  async toggleArchive(category: Category): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    try {
      await this.finance.setCategoryArchived(category.id, !category.archived);
    } catch {
      this.error.set('No se pudo cambiar el estado de la categoría.');
    } finally {
      this.saving.set(false);
    }
  }
}
