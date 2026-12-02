import type { OrderStatus } from '../api/types';

export const POLL_INTERVAL_MS = 2_000;
export const POLL_TIMEOUT_MS = 60_000;

export function nextPollInterval(
  status: OrderStatus | undefined,
  startedAt: number,
  now: number,
): number | false {
  if (status !== 'PENDING') return false;
  return now - startedAt < POLL_TIMEOUT_MS ? POLL_INTERVAL_MS : false;
}
