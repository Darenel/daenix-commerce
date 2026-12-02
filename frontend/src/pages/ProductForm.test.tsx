import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProductForm, validateProduct } from './ProductForm';
import { mockFetch, renderRoute } from '../test/utils';

describe('validateProduct', () => {
  it('follows the inventory service validation rules', () => {
    expect(validateProduct({ sku: 'A', name: 'B', price: '10', stock: '0' }).input).toEqual({ sku: 'A', name: 'B', price: 10, stock: 0 });
    const bad = validateProduct({ sku: '', name: 'x'.repeat(161), price: '0', stock: '-1' });
    expect(bad.input).toBeNull();
    expect(Object.keys(bad.errors).sort()).toEqual(['name', 'price', 'sku', 'stock']);
  });
});

describe('ProductForm', () => {
  it('shows a duplicate SKU error on HTTP 409', async () => {
    const user = userEvent.setup();
    mockFetch((call) =>
      call.method === 'POST' && call.url === '/api/v1/products'
        ? { status: 409, body: { code: 'CONFLICT', message: 'Conflicting record' } }
        : undefined,
    );
    const onCreated = vi.fn();
    renderRoute(<ProductForm onCreated={onCreated} onCancel={() => {}} />, { path: '/', url: '/' });

    await user.type(screen.getByLabelText('SKU'), 'DEMO-BB-01');
    await user.type(screen.getByLabelText('Name'), 'Duplicate');
    await user.type(screen.getByLabelText('Price (PEN)'), '50');
    await user.click(screen.getByRole('button', { name: 'Create product' }));

    expect(await screen.findByText('A product with this SKU already exists.')).toBeInTheDocument();
    expect(onCreated).not.toHaveBeenCalled();
  });
});
