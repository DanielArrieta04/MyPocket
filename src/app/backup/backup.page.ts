import { Component, inject, signal } from '@angular/core';
import { IonButton, IonContent, IonHeader, IonTitle, IonToolbar } from '@ionic/angular';

import { BackupService } from '../core/services/backup.service';

@Component({
  selector: 'app-backup',
  templateUrl: './backup.page.html',
  imports: [IonButton, IonContent, IonHeader, IonTitle, IonToolbar],
})
export class BackupPage {
  private readonly backup = inject(BackupService);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly file = signal<File | null>(null);

  async download(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const contents = await this.backup.export();
      const url = URL.createObjectURL(new Blob([contents], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `mypocket-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      this.error.set('No se pudo descargar la copia de seguridad.');
    } finally {
      this.busy.set(false);
    }
  }

  async restore(): Promise<void> {
    const file = this.file();
    if (!file || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const rows = this.backup.readBackup(await file.text());
      if (!window.confirm('¿Restaurar esta copia? Los datos actuales de MyPocket serán reemplazados.')) {
        return;
      }
      await this.backup.restore(rows);
      window.location.reload();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'No se pudo restaurar la copia.');
    } finally {
      this.busy.set(false);
    }
  }
}
