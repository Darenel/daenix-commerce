
const penFormatter = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'PEN' });

export function toCents(amount: number): number {
  return Math.round(amount * 100);
}

export function sumCents(amounts: readonly number[]): number {
  return amounts.reduce((acc, value) => acc + toCents(value), 0);
}

export function formatPEN(amount: number | null | undefined): string {
  return amount == null ? '—' : penFormatter.format(amount);
}

export function formatCents(cents: number): string {
  return penFormatter.format(cents / 100);
}

export function estimateTotalCents(price: number, quantity: number): number {
  return toCents(price) * quantity;
}

const PRICE_PATTERN = /^\d{1,10}(\.\d{1,2})?$/;

export type ParseResult = { ok: true; value: number } | { ok: false; error: string };

export function parsePrice(raw: string): ParseResult {
  const text = raw.trim().replace(',', '.');
  if (!text) return { ok: false, error: 'Enter a price.' };
  if (!PRICE_PATTERN.test(text)) return { ok: false, error: 'Enter a number with up to two decimal places (e.g. 79.90).' };
  const value = Number(text);
  if (!(value >= 0.01)) return { ok: false, error: 'Price must be greater than zero.' };
  return { ok: true, value };
}
