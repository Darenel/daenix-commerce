import { describe, expect, it } from 'vitest';
import { fetchAllPages } from '../api/fetchAll';
import { shouldRetryQuery } from '../api/queries';
import { ApiError } from '../api/client';
import { summarizeOrders } from '../pages/Dashboard';
import type { Order } from '../api/types';
import { resolveIntent } from './idempotency';
import { formatCents, parsePrice, sumCents } from './money';
import { nextPollInterval, POLL_INTERVAL_MS, POLL_TIMEOUT_MS } from './polling';

describe('order idempotency', () => {
  const input = { customer: 'Demo Customer', productId: 'p1', quantity: 2 };
  let n = 0;
  const gen = () => `key-${++n}`;

  it('reuses the key for the same payload', () => {
    const first = resolveIntent(null, input, gen);
    const retry = resolveIntent(first, { ...input }, gen);
    expect(retry.key).toBe(first.key);
  });

  it('creates a new key when any field changes', () => {
    const first = resolveIntent(null, input, gen);
    expect(resolveIntent(first, { ...input, quantity: 3 }, gen).key).not.toBe(first.key);
    expect(resolveIntent(first, { ...input, customer: 'Other' }, gen).key).not.toBe(first.key);
    expect(resolveIntent(first, { ...input, productId: 'p2' }, gen).key).not.toBe(first.key);
  });
});

describe('amounts in PEN', () => {
  it('sums integer cents without rounding errors', () => {
    expect(sumCents([0.1, 0.2])).toBe(30);
    expect(sumCents([79, 89, 0.01])).toBe(16801);
  });

  it('validates positive prices with up to two decimal places', () => {
    expect(parsePrice('79.90')).toEqual({ ok: true, value: 79.9 });
    expect(parsePrice('79,5')).toEqual({ ok: true, value: 79.5 });
    expect(parsePrice('0').ok).toBe(false);
    expect(parsePrice('1.234').ok).toBe(false);
    expect(parsePrice('').ok).toBe(false);
  });

  it('formats amounts in soles', () => {
    expect(formatCents(16801)).toMatch(/168[.,]01/);
  });
});

describe('dashboard', () => {
  const order = (status: Order['status'], total: number | null): Order => ({
    id: Math.random().toString(), customer: 'c', productId: 'p', quantity: 1, status, total, createdAt: '2026-01-01T00:00:00Z',
  });

  it('counts each status and sums only paid orders', () => {
    const { counts, paidCents } = summarizeOrders([
      order('PAID', 79), order('PAID', 89.1), order('CONFIRMED', 50), order('PENDING', null), order('REJECTED', null),
    ]);
    expect(counts).toEqual({ PENDING: 1, CONFIRMED: 1, REJECTED: 1, PAID: 2 });
    expect(paidCents).toBe(16810);
  });
});

describe('fetchAllPages', () => {
  const items = (from: number, count: number) => Array.from({ length: count }, (_, i) => ({ id: String(from + i) }));

  it('reads full pages until it reaches a short page', async () => {
    const result = await fetchAllPages(async ({ offset }) => (offset === 0 ? items(0, 100) : items(100, 30)));
    expect(result).toMatchObject({ complete: true, pages: 2 });
    expect(result.items).toHaveLength(130);
  });

  it('marks results as partial at the page limit', async () => {
    const result = await fetchAllPages(async ({ offset }) => items(offset, 100), { maxPages: 3 });
    expect(result).toMatchObject({ complete: false, pages: 3 });
  });

  it('removes duplicate records across pages', async () => {
    const result = await fetchAllPages(async ({ offset }) => (offset === 0 ? items(0, 100) : items(99, 5)));
    expect(result.items).toHaveLength(104);
  });
});

describe('order polling', () => {
  it('polls pending orders every two seconds until the timeout', () => {
    expect(nextPollInterval('PENDING', 0, 1_000)).toBe(POLL_INTERVAL_MS);
    expect(nextPollInterval('PENDING', 0, POLL_TIMEOUT_MS)).toBe(false);
    expect(nextPollInterval('CONFIRMED', 0, 1_000)).toBe(false);
    expect(nextPollInterval(undefined, 0, 1_000)).toBe(false);
  });
});

describe('read retries', () => {
  it('retries network and server errors only', () => {
    expect(shouldRetryQuery(0, new ApiError(0, 'NETWORK', ''))).toBe(true);
    expect(shouldRetryQuery(0, new ApiError(503, null, ''))).toBe(true);
    expect(shouldRetryQuery(2, new ApiError(503, null, ''))).toBe(false);
    expect(shouldRetryQuery(0, new ApiError(404, 'NOT_FOUND', ''))).toBe(false);
    expect(shouldRetryQuery(0, new ApiError(409, 'CONFLICT', ''))).toBe(false);
  });
});
