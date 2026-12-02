import type { OrderStatus } from '../api/types';

const dateTimeFormatter = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : dateTimeFormatter.format(date);
}

export function shortId(id: string): string {
  return id.slice(0, 8);
}

export const STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING: 'Pending',
  CONFIRMED: 'Confirmed',
  REJECTED: 'Rejected',
  PAID: 'Paid (simulated)',
};

const envThreshold = Number(import.meta.env.VITE_LOW_STOCK_THRESHOLD);
export const LOW_STOCK_THRESHOLD = Number.isInteger(envThreshold) && envThreshold >= 0 ? envThreshold : 5;
