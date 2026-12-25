import { Directive, ElementRef, afterNextRender, inject, input } from '@angular/core';
import autoAnimate, { AutoAnimateOptions } from '@formkit/auto-animate';

@Directive({
  selector: '[appAutoAnimate]',
  standalone: true,
})
export class AutoAnimateDirective {
  private readonly el = inject(ElementRef<HTMLElement>);
  readonly options = input<Partial<AutoAnimateOptions> | '' | undefined>(undefined, {
    alias: 'appAutoAnimate',
  });

  constructor() {
    afterNextRender(() => {
      const opts = this.options();
      autoAnimate(this.el.nativeElement, {
        duration: 220,
        easing: 'ease-out',
        ...(opts && typeof opts === 'object' ? opts : {}),
      });
    });
  }
}
