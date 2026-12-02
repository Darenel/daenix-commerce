import { describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NewOrderPage } from './NewOrder';
import { mockFetch, PRODUCTS, renderRoute } from '../test/utils';

const ORDER = {
  id: '30000000-0000-0000-0000-000000000001',
  customer: 'Demo Customer',
  productId: PRODUCTS[0]!.id,
  quantity: 2,
  status: 'PENDING',
  total: null,
  createdAt: '2026-12-01T20:00:00Z',
};

function setup(postReplies: Array<{ status: number; body?: unknown } | Error>) {
  const replies = [...postReplies];
  const { calls } = mockFetch((call) => {
    if (call.method === 'GET' && call.url.startsWith('/api/v1/products')) return { status: 200, body: PRODUCTS };
    if (call.method === 'POST' && call.url === '/api/v1/orders') return replies.shift();
    return undefined;
  });
  renderRoute(<NewOrderPage />, {
    path: '/orders/new',
    url: '/orders/new',
    extraRoutes: [{ path: '/orders/:id', element: <p>Order details</p> }],
  });
  return { calls, posts: () => calls.filter((c) => c.method === 'POST') };
}

async function fill(user: ReturnType<typeof userEvent.setup>, quantity = '2') {
  await user.type(await screen.findByLabelText('Customer'), 'Demo Customer');
  await user.selectOptions(screen.getByLabelText('Product'), PRODUCTS[0]!.id);
  const qty = screen.getByLabelText('Quantity');
  await user.clear(qty);
  await user.type(qty, quantity);
}

describe('New order', () => {
  it('validates the fields before sending a request', async () => {
    const user = userEvent.setup();
    const { posts } = setup([]);
    const qty = await screen.findByLabelText('Quantity');
    await user.clear(qty);
    await user.type(qty, '101');
    await user.click(screen.getByRole('button', { name: 'Create order' }));

    expect(screen.getByText(/Enter the customer name/)).toBeInTheDocument();
    expect(screen.getByText('Select a product.')).toBeInTheDocument();
    expect(screen.getByText('Enter a whole number between 1 and 100.')).toBeInTheDocument();
    expect(screen.getByLabelText('Quantity')).toHaveAttribute('aria-invalid', 'true');
    expect(posts()).toHaveLength(0);
  });

  it.each([
    { scenario: 'network failure', failure: new TypeError('Failed to fetch') },
    { scenario: 'gateway outage', failure: { status: 502, body: { code: 'NETWORK', message: 'Could not reach the gateway.' } } },
  ])('retries after a $scenario with the same key and omits the total', async ({ failure }) => {
    const user = userEvent.setup();
    const { posts } = setup([failure, { status: 202, body: ORDER }]);
    await fill(user);

    await user.click(screen.getByRole('button', { name: 'Create order' }));
    expect(await screen.findByText(/The order may already exist/)).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Could not reach the gateway');

    await user.click(screen.getByRole('button', { name: 'Retry with the same key' }));
    expect(await screen.findByText('Order details')).toBeInTheDocument();

    const [first, second] = posts();
    expect(first!.headers['Idempotency-Key']).toMatch(/^[0-9a-f-]{36}$/);
    expect(second!.headers['Idempotency-Key']).toBe(first!.headers['Idempotency-Key']);
    expect(second!.body).toEqual({ customer: 'Demo Customer', productId: PRODUCTS[0]!.id, quantity: 2 });
    expect(second!.body).not.toHaveProperty('total');
  });

  it('uses a new key when the order changes after an error', async () => {
    const user = userEvent.setup();
    const { posts } = setup([{ status: 503 }, { status: 202, body: { ...ORDER, quantity: 3 } }]);
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Create order' }));
    await screen.findByText(/HTTP 503/);

    const qty = screen.getByLabelText('Quantity');
    await user.clear(qty);
    await user.type(qty, '3');
    expect(screen.getByText(/The next submission will create a new order/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create order' }));

    await waitFor(() => expect(posts()).toHaveLength(2));
    const [first, second] = posts();
    expect(second!.headers['Idempotency-Key']).not.toBe(first!.headers['Idempotency-Key']);
  });
});
