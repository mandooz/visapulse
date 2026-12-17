import type { VisaStatus } from './types';

export const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export function formatMoney(amount: number, symbol: string, currencyCode: string): string {
  const zeroDecimalCurrencies = new Set([
    'JPY', 'KRW', 'VND', 'IDR', 'COP', 'HUF', 'TZS', 'ARS', 'LKR', 'ALL', 'AMD', 'RSD', 'KES', 'EGP', 'INR',
  ]);
  const rounded = zeroDecimalCurrencies.has(currencyCode)
    ? Math.round(amount)
    : Math.round(amount);

  const formatted = rounded.toLocaleString('en-US');
  return `${symbol}${formatted}`;
}

export function formatUsd(amount: number): string {
  return `$${Math.round(amount).toLocaleString('en-US')}`;
}

export function getVisaBadgeText(status: VisaStatus, stayDays: number, isDomestic = false): string {
  if (isDomestic) return 'Domestic';
  if (status === 'visa-free') return `Visa-Free ${stayDays}d`;
  if (status === 'voa') return `VOA ${stayDays}d`;
  if (status === 'evisa') return `eVisa ${stayDays}d`;
  return 'Visa Required';
}

export function getVisaStatusLabel(status: VisaStatus): string {
  if (status === 'visa-free') return 'Visa-Free';
  if (status === 'voa') return 'Visa on Arrival';
  if (status === 'evisa') return 'eVisa / eTA';
  return 'Embassy Visa Required';
}

export function getVisaBadgeClass(status: VisaStatus): string {
  if (status === 'visa-free') return 'badge badge-visa-free';
  if (status === 'voa') return 'badge badge-voa';
  if (status === 'evisa') return 'badge badge-evisa';
  return 'badge badge-visa-required';
}

export function getClimateLabel(tempC: number, rainDays: number): string {
  const dry = rainDays <= 5 ? 'Dry' : rainDays <= 11 ? 'Mixed' : 'Rainy';
  if (tempC >= 33) return `Hot · ${dry}`;
  if (tempC >= 22) return `Warm & Sunny · ${dry}`;
  if (tempC >= 14) return `Mild City · ${dry}`;
  return `Cool & Crisp · ${dry}`;
}

export function formatIsoDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}
