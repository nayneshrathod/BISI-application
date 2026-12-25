import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

export const indianPhoneValidator: ValidatorFn = (
  control: AbstractControl
): ValidationErrors | null => {
  const value = String(control.value ?? '').replace(/\D/g, '');
  if (!value) return null;
  const valid = /^[6-9]\d{9}$/.test(value) || /^91[6-9]\d{9}$/.test(value);
  return valid ? null : { indianPhone: true };
};

export const positiveNumberValidator: ValidatorFn = (
  control: AbstractControl
): ValidationErrors | null => {
  const num = Number(control.value);
  if (control.value === null || control.value === '') return null;
  return Number.isFinite(num) && num > 0 ? null : { positiveNumber: true };
};

export function splitPayoutMatchesNet(
  cash: number,
  upi: number,
  bank: number,
  netPayout: number
): boolean {
  return Math.round((cash + upi + bank) * 100) === Math.round(netPayout * 100);
}
