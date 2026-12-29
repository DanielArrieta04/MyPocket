import { DOCUMENT } from '@angular/common';
import { computed, inject, Injectable, signal } from '@angular/core';
import { App } from '@capacitor/app';
import { Capacitor, registerPlugin } from '@capacitor/core';

const auth = registerPlugin<{ authenticate(): Promise<void> }>('DeviceAuth');
const LOCK_KEY = 'mypocket.deviceLock';
const BACKGROUND_LIMIT = 30_000;

@Injectable({ providedIn: 'root' })
export class AppLockService {
  private readonly storage = inject(DOCUMENT).defaultView?.localStorage;
  private readonly protection = signal(this.storage?.getItem(LOCK_KEY) === 'true');
  private readonly needsAuthentication = signal(this.protection());
  private readonly foreground = signal(true);
  private backgroundAt: number | null = null;
  private promptedForLock = false;

  readonly supported = Capacitor.getPlatform() === 'android' && Capacitor.isPluginAvailable('DeviceAuth');
  readonly enabled = this.protection.asReadonly();
  readonly locked = this.needsAuthentication.asReadonly();
  readonly active = this.foreground.asReadonly();
  readonly covered = computed(() => this.locked() || (this.enabled() && !this.active()));
  readonly busy = signal(false);
  readonly error = signal('');

  constructor() {
    if (!this.supported) return;
    void App.addListener('appStateChange', ({ isActive }) => {
      if (!isActive) {
        this.backgroundAt ??= Date.now();
      } else {
        if (this.enabled() && this.backgroundAt !== null) {
          const elapsed = Date.now() - this.backgroundAt;
          if (elapsed < 0 || elapsed > BACKGROUND_LIMIT) this.needsAuthentication.set(true);
        }
        this.backgroundAt = null;
      }
      this.foreground.set(isActive);
    }).catch(() => {
      if (this.enabled()) this.needsAuthentication.set(true);
    });
  }

  async setEnabled(value: boolean): Promise<void> {
    if (value === this.enabled() || !(await this.authenticate())) return;
    this.storage?.setItem(LOCK_KEY, String(value));
    this.protection.set(value);
    this.needsAuthentication.set(false);
  }

  async unlock(): Promise<void> {
    if (this.locked() && this.active() && (await this.authenticate())) {
      this.promptedForLock = false;
      this.needsAuthentication.set(false);
    }
  }

  async unlockAutomatically(): Promise<void> {
    if (!this.active() || !this.locked() || this.promptedForLock) return;
    this.promptedForLock = true;
    await this.unlock();
  }

  private async authenticate(): Promise<boolean> {
    if (this.busy()) return false;
    if (!this.supported) {
      this.error.set('El bloqueo del dispositivo está disponible en la app de Android.');
      return false;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      await auth.authenticate();
      return true;
    } catch (error) {
      this.error.set(
        (error as { code?: string } | null)?.code === 'DEVICE_NOT_SECURE'
          ? 'Configura un PIN, patrón o contraseña en los Ajustes de Android.'
          : 'No se confirmó tu identidad. Puedes volver a intentarlo.',
      );
      return false;
    } finally {
      this.busy.set(false);
    }
  }
}
