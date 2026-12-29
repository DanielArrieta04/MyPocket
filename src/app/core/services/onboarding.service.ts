import { DOCUMENT } from '@angular/common';
import { inject, Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class OnboardingService {
  private readonly storage = inject(DOCUMENT).defaultView?.localStorage;
  private readonly stage = signal<'welcome' | 'tour' | 'closed'>(
    this.storage?.getItem('onboarding_completed') === 'true' ? 'closed' : 'welcome',
  );
  readonly mode = this.stage.asReadonly();

  startTour(): void {
    this.stage.set('tour');
  }

  complete(): void {
    this.storage?.setItem('onboarding_completed', 'true');
    this.stage.set('closed');
  }
}
