import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
  name: 'maskPhone',
  standalone: true,
})
export class MaskPhonePipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    if (!value) return '—';
    const digits = value.replace(/\D/g, '');
    if (digits.length < 6) return value;
    const last4 = digits.slice(-4);
    const prefix = digits.length > 10 ? `+${digits.slice(0, digits.length - 10)} ` : '';
    return `${prefix}••••••${last4}`;
  }
}
