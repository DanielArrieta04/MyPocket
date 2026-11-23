import { Injectable, signal } from '@angular/core';

export interface MovementFeedback {
  id: string;
  title: string;
  amount: number;
}

@Injectable({ providedIn: 'root' })
export class MovementFeedbackService {
  private readonly current = signal<MovementFeedback | null>(null);
  private timer?: ReturnType<typeof setTimeout>;
  readonly notice = this.current.asReadonly();

  show(notice: MovementFeedback): void {
    this.current.set(notice);
    this.resume();
  }

  pause(): void {
    clearTimeout(this.timer);
  }

  resume(): void {
    this.pause();
    if (this.notice()) this.timer = setTimeout(() => this.dismiss(), 7000);
  }

  dismiss(): void {
    this.pause();
    this.current.set(null);
  }
}
