import type { CreateOrderInput } from '../api/types';

export interface OrderIntent {
  key: string;
  fingerprint: string;
}

export function fingerprint(input: CreateOrderInput): string {
  return JSON.stringify([input.customer, input.productId, input.quantity]);
}

// A retry must reuse the key bound to the original payload.
export function resolveIntent(
  previous: OrderIntent | null,
  input: CreateOrderInput,
  generateKey: () => string = () => crypto.randomUUID(),
): OrderIntent {
  const current = fingerprint(input);
  if (previous && previous.fingerprint === current) return previous;
  return { key: generateKey(), fingerprint: current };
}
