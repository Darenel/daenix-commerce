import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { OrderDetailPage } from './OrderDetail';
import { mockFetch, PRODUCTS, renderRoute } from '../test/utils';
import type { Order } from '../api/types';

const ID = '30000000-0000-0000-0000-000000000009';
const base: Order = {
  id: ID,
  customer: 'Demo Customer',
  productId: PRODUCTS[0]!.id,
  quantity: 1,
  status: 'PENDING',
  total: null,
  createdAt: '2026-12-01T20:00:00Z',
};

function setup(order: Order, payReply?: { status: number; body?: unknown }) {
  const { calls } = mockFetch((call) => {
    if (call.method === 'GET' && call.url === `/api/v1/orders/${ID}/detail`) return { status: 200, body: { order, product: PRODUCTS[0], productState: 'AVAILABLE' } };
    if (call.method === 'POST' && call.url === `/api/v1/orders/${ID}/simulated-payment`) return payReply;
    return undefined;
  });
  renderRoute(<OrderDetailPage />, { path: '/orders/:id', url: `/orders/${ID}` });
  return calls;
}

describe('Order details', () => {
  it('shows the reservation in progress for pending orders', async () => {
    setup(base);
    expect(await screen.findByText('Reserving stock…')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Record simulated payment/ })).not.toBeInTheDocument();
  });

  it('asks for confirmation before recording a simulated payment', async () => {
    const user = userEvent.setup();
    const calls = setup({ ...base, status: 'CONFIRMED', total: 79 }, { status: 200, body: { ...base, status: 'PAID', total: 79 } });

    await user.click(await screen.findByRole('button', { name: 'Record simulated payment' }));
    const dialog = screen.getByRole('dialog', { name: 'Confirm simulated payment' });
    expect(within(dialog).getByText(/no card details are needed/i)).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);

    await user.click(within(dialog).getByRole('button', { name: 'Mark as paid (simulated)' }));
    expect(await screen.findByText('Simulated payment recorded.')).toBeInTheDocument();
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1);
  });

  it('explains insufficient stock for a rejected order with a known product', async () => {
    setup({ ...base, status: 'REJECTED', quantity: 50 });
    expect(await screen.findByText('Order rejected.')).toBeInTheDocument();
    expect(await screen.findByText(/did not have enough stock/)).toBeInTheDocument();
  });

  it('keeps the order visible and retries when inventory recovers', async () => {
    const user = userEvent.setup();
    let slow = true;
    mockFetch(({ url }) => {
      if (url !== `/api/v1/orders/${ID}/detail`) return undefined;
      const detail = { order: { ...base, status: 'CONFIRMED' }, product: slow ? null : PRODUCTS[0], productState: slow ? 'UNAVAILABLE' : 'AVAILABLE' };
      return { status: 200, body: detail };
    });
    renderRoute(<OrderDetailPage />, { path: '/orders/:id', url: `/orders/${ID}` });
    expect(await screen.findByText('Demo Customer')).toBeInTheDocument();
    slow = false;
    await user.click(screen.getByRole('button', { name: 'Retry product lookup' }));
    expect(await screen.findByText(/DEMO-BB-01 · Blind Box Demo/)).toBeInTheDocument();
  });

  it('shows an explicit error for a missing order', async () => {
    mockFetch((call) => {
      if (call.url.startsWith('/api/v1/products')) return { status: 200, body: PRODUCTS };
      return { status: 404, body: { code: 'NOT_FOUND', message: 'Order not found' } };
    });
    renderRoute(<OrderDetailPage />, { path: '/orders/:id', url: `/orders/${ID}` });
    expect(await screen.findByText('Order not found')).toBeInTheDocument();
    expect(screen.getByText('No order exists with this ID.')).toBeInTheDocument();
  });
});
