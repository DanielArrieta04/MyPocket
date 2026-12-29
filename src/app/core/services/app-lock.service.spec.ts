import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { AppLockService } from './app-lock.service';

const native = vi.hoisted(() => ({
  authenticate: vi.fn<() => Promise<void>>(),
  android: true,
  stateChange: undefined as ((state: { isActive: boolean }) => void) | undefined,
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: { getPlatform: () => (native.android ? 'android' : 'web'), isPluginAvailable: () => native.android },
  registerPlugin: () => ({ authenticate: native.authenticate }),
}));
vi.mock('@capacitor/app', () => ({
  App: {
    addListener: async (_event: string, callback: typeof native.stateChange) => {
      native.stateChange = callback;
    },
  },
}));

describe('AppLockService', () => {
  const key = 'mypocket.deviceLock';

  beforeEach(() => {
    localStorage.removeItem(key);
    native.android = true;
    native.authenticate.mockReset();
    native.authenticate.mockResolvedValue(undefined);
    vi.useFakeTimers();
  });

  afterEach(() => {
    localStorage.removeItem(key);
    vi.useRealTimers();
  });

  it('keeps the startup covered after a canceled prompt and unlocks only on success', async () => {
    localStorage.setItem(key, 'true');
    native.authenticate.mockRejectedValueOnce(new Error('canceled'));
    const lock = TestBed.inject(AppLockService);
    expect(lock.covered()).toBe(true);
    await lock.unlockAutomatically();
    expect(lock.covered()).toBe(true);
    await lock.unlockAutomatically();
    expect(native.authenticate).toHaveBeenCalledTimes(1);
    await lock.unlock();
    expect(lock.covered()).toBe(false);
  });

  it('covers the background immediately and requires authentication after 30 seconds away', async () => {
    const lock = TestBed.inject(AppLockService);
    await lock.setEnabled(true);
    native.stateChange?.({ isActive: false });
    expect(lock.covered()).toBe(true);
    vi.advanceTimersByTime(30_000);
    native.stateChange?.({ isActive: true });
    expect(lock.covered()).toBe(false);
    native.stateChange?.({ isActive: false });
    vi.advanceTimersByTime(30_001);
    native.stateChange?.({ isActive: true });
    expect(lock.locked()).toBe(true);
  });

  it('keeps an enabled lock closed when native authentication is unavailable', async () => {
    native.android = false;
    localStorage.setItem(key, 'true');
    const lock = TestBed.inject(AppLockService);
    await lock.unlock();
    expect(lock.covered()).toBe(true);
    expect(native.authenticate).not.toHaveBeenCalled();
  });
});
