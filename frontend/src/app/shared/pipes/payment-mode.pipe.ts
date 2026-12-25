import { Pipe, PipeTransform } from '@angular/core';
import { PaymentMode } from '../../core/models/bisi.models';

@Pipe({
  name: 'paymentMode',
  standalone: true,
})
export class PaymentModePipe implements PipeTransform {
  transform(value: PaymentMode | string | null | undefined): string {
    switch (value) {
      case 'UPI':
        return 'UPI';
      case 'CASH':
        return 'Cash';
      case 'BANK_TRANSFER':
        return 'Bank Transfer';
      default:
        return value ? String(value) : '—';
    }
  }
}
