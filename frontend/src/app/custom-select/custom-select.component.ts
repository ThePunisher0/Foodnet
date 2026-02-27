import {
  Component,
  Input,
  Output,
  EventEmitter,
  ElementRef,
  HostListener,
  forwardRef,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  ControlValueAccessor,
  NG_VALUE_ACCESSOR,
  FormsModule,
} from '@angular/forms';

@Component({
  selector: 'app-custom-select',
  standalone: true,
  imports: [CommonModule, FormsModule],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => CustomSelectComponent),
      multi: true,
    },
  ],
  template: `
    <div class="relative w-full" [class.z-50]="isOpen" (click)="toggle($event)">
      <div
        class="block w-full px-3.5 py-2 border border-gray-200 rounded-xl text-sm text-gray-800 bg-gray-50 transition-all flex justify-between items-center cursor-pointer select-none"
        [class.ring-2]="isOpen"
        [class.ring-indigo-500]="isOpen"
        [class.border-indigo-500]="isOpen"
        [class.bg-white]="isOpen"
      >
        <span
          class="truncate pr-2 block overflow-hidden"
          [title]="getLabel()"
          >{{ getLabel() }}</span
        >
        <svg
          class="h-4 w-4 text-gray-400 flex-shrink-0 transition-transform duration-200"
          [class.rotate-180]="isOpen"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="M19 9l-7 7-7-7"
          />
        </svg>
      </div>

      <div
        *ngIf="isOpen"
        class="absolute z-[100] w-full mt-1 bg-white border border-gray-200 rounded-xl shadow-[0_10px_40px_-10px_rgba(0,0,0,0.15)] max-h-60 overflow-y-auto overflow-x-hidden origin-top animate-subtle-zoom custom-scrollbar"
        (click)="$event.stopPropagation()"
      >
        <div
          class="px-3 md:px-4 py-2 hover:bg-orange-50 cursor-pointer text-sm text-gray-700 font-medium transition-colors"
          [class.bg-orange-50]="value === null || value === ''"
          [class.text-orange-700]="value === null || value === ''"
          (click)="selectOption(null, $event)"
        >
          {{ placeholder }}
        </div>

        <div
          *ngFor="let opt of options"
          class="px-3 md:px-4 py-2 hover:bg-orange-50 cursor-pointer text-sm text-gray-700 transition-colors truncate"
          [class.bg-orange-50]="value === opt.value"
          [class.text-orange-700]="value === opt.value"
          [class.font-bold]="value === opt.value"
          [title]="opt.label"
          (click)="selectOption(opt.value, $event)"
        >
          {{ opt.label }}
        </div>
      </div>
    </div>
  `,
  styles: [
    `
      .custom-scrollbar::-webkit-scrollbar {
        width: 6px;
      }
      .custom-scrollbar::-webkit-scrollbar-track {
        background: #f1f1f1;
        border-radius: 8px;
      }
      .custom-scrollbar::-webkit-scrollbar-thumb {
        background: #c1c1c1;
        border-radius: 8px;
      }
      .custom-scrollbar::-webkit-scrollbar-thumb:hover {
        background: #a8a8a8;
      }
    `,
  ],
})
export class CustomSelectComponent implements ControlValueAccessor {
  @Input() options: { label: string; value: any }[] = [];
  @Input() placeholder = '— None —';
  @Input() disabled = false;

  value: any = null;
  isOpen = false;

  onChange: any = () => {};
  onTouched: any = () => {};

  constructor(private eRef: ElementRef) {}

  @HostListener('document:click', ['$event'])
  clickout(event: any) {
    if (!this.eRef.nativeElement.contains(event.target)) {
      this.close();
    }
  }

  toggle(event: Event) {
    if (this.disabled) return;
    this.isOpen = !this.isOpen;
    if (this.isOpen) {
      this.onTouched();
    }
  }

  close() {
    this.isOpen = false;
  }

  selectOption(val: any, event: Event) {
    event.stopPropagation();
    this.value = val;
    this.onChange(val);
    this.close();
  }

  getLabel() {
    if (this.value === null || this.value === undefined || this.value === '')
      return this.placeholder;
    const opt = this.options.find((o) => o.value === this.value);
    return opt ? opt.label : this.placeholder;
  }

  writeValue(obj: any): void {
    this.value = obj;
  }
  registerOnChange(fn: any): void {
    this.onChange = fn;
  }
  registerOnTouched(fn: any): void {
    this.onTouched = fn;
  }
  setDisabledState?(isDisabled: boolean): void {
    this.disabled = isDisabled;
  }
}
