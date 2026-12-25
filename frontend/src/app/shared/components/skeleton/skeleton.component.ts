import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-skeleton',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="skeleton-shimmer"
      [style.width]="width()"
      [style.height]="height()"
      [class.rounded-full]="rounded()"
      aria-hidden="true"
    ></div>
  `,
})
export class SkeletonComponent {
  readonly width = input<string>('100%');
  readonly height = input<string>('1rem');
  readonly rounded = input<boolean>(false);
}
