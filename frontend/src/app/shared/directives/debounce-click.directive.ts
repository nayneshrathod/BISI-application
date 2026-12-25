import { Directive, HostListener, input, output } from '@angular/core';

@Directive({
  selector: '[appDebounceClick]',
  standalone: true,
})
export class DebounceClickDirective {
  readonly debounceTimeMs = input<number>(400);
  readonly debounceClick = output<MouseEvent>();

  private timerId: ReturnType<typeof setTimeout> | null = null;

  @HostListener('click', ['$event'])
  onClick(event: MouseEvent): void {
    if (this.timerId !== null) {
      clearTimeout(this.timerId);
    }
    this.timerId = setTimeout(() => {
      this.debounceClick.emit(event);
      this.timerId = null;
    }, this.debounceTimeMs());
  }
}
