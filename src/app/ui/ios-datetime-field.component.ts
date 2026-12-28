import { Component, input, output, viewChild } from '@angular/core';
import { IonDatetime, IonDatetimeButton, IonModal } from '@ionic/angular';

type Presentation = 'month-year' | 'date' | 'time' | 'date-time';
let nextPickerId = 0;

@Component({
  selector: 'app-ios-datetime-field',
  imports: [IonDatetimeButton, IonModal, IonDatetime],
  templateUrl: './ios-datetime-field.component.html',
  host: { role: 'group', '[attr.aria-label]': 'label()' },
})
export class IosDatetimeFieldComponent {
  readonly pickerId = 'pocket-datetime-' + ++nextPickerId;
  readonly picker = viewChild(IonDatetime);
  readonly presentation = input.required<Presentation>();
  readonly label = input.required<string>();
  readonly value = input('');
  readonly min = input<string>();
  readonly disabled = input(false);
  readonly clearable = input(false);
  readonly valueChange = output<string>();

  get maximum(): string | undefined {
    if (this.presentation() === 'time') return undefined;
    return String(Math.max(new Date().getFullYear() + 100, Number(this.value().slice(0, 4)) || 0));
  }

  changed(value: string | string[] | null | undefined): void {
    if (typeof value !== 'string') {
      if (this.clearable()) this.valueChange.emit('');
      return;
    }

    switch (this.presentation()) {
      case 'month-year':
        this.valueChange.emit(value.slice(0, 7));
        break;
      case 'date':
        this.valueChange.emit(value.slice(0, 10));
        break;
      case 'time': {
        const time = /(?:^|T)(\d{2}:\d{2})(?::(\d{2}))?/.exec(value);
        if (!time) return;
        const previousSeconds = time[1] === this.value().slice(0, 5) ? this.value().slice(6, 8) : '';
        const seconds = time[2] ?? (previousSeconds || '00');
        this.valueChange.emit(time[1] + ':' + seconds);
        break;
      }
      case 'date-time':
        this.valueChange.emit(value.slice(0, 19));
        break;
    }
  }
}
