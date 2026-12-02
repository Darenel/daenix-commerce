import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../api/client';
import { api } from '../api/endpoints';
import { queryKeys } from '../api/queries';
import { API_LIMITS, type Product, type ProductInput } from '../api/types';
import { Field } from '../components/Field';
import { InlineAlert } from '../components/States';
import { describeError } from '../lib/errors';
import { parsePrice } from '../lib/money';

type Fields = { sku: string; name: string; price: string; stock: string };
type Errors = Partial<Record<keyof Fields, string>>;

export function validateProduct(fields: Fields): { errors: Errors; input: ProductInput | null } {
  const errors: Errors = {};
  const sku = fields.sku.trim();
  const name = fields.name.trim();
  if (!sku) errors.sku = 'Enter a SKU.';
  else if (sku.length > API_LIMITS.skuMax) errors.sku = `Maximum: ${API_LIMITS.skuMax} characters.`;
  if (!name) errors.name = 'Enter a product name.';
  else if (name.length > API_LIMITS.nameMax) errors.name = `Maximum: ${API_LIMITS.nameMax} characters.`;

  const price = parsePrice(fields.price);
  if (!price.ok) errors.price = price.error;

  const stockText = fields.stock.trim();
  const stock = Number(stockText);
  if (!stockText || !/^\d+$/.test(stockText) || stock > API_LIMITS.stockMax) {
    errors.stock = `Enter a whole number between 0 and ${API_LIMITS.stockMax.toLocaleString('en-US')}.`;
  }

  if (Object.keys(errors).length > 0 || !price.ok) return { errors, input: null };
  return { errors, input: { sku, name, price: price.value, stock } };
}

export function ProductForm({ onCreated, onCancel }: { onCreated: (product: Product) => void; onCancel: () => void }) {
  const queryClient = useQueryClient();
  const [fields, setFields] = useState<Fields>({ sku: '', name: '', price: '', stock: '0' });
  const [errors, setErrors] = useState<Errors>({});

  const mutation = useMutation({
    mutationFn: (input: ProductInput) => api.createProduct(input),
    onSuccess: (product) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.products });
      onCreated(product);
    },
  });

  function update<K extends keyof Fields>(key: K, value: string) {
    setFields((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }));
    if (mutation.isError) mutation.reset();
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (mutation.isPending) return;
    const result = validateProduct(fields);
    setErrors(result.errors);
    if (result.input) mutation.mutate(result.input);
  }

  const apiError = mutation.error;
  const uncertain = apiError instanceof ApiError && apiError.isUncertain;

  return (
    <form className="form" onSubmit={onSubmit} noValidate aria-busy={mutation.isPending}>
      <Field label="SKU" id="p-sku" error={errors.sku} hint="Unique SKU, e.g. DEMO-BB-03">
        <input id="p-sku" value={fields.sku} maxLength={API_LIMITS.skuMax} onChange={(e) => update('sku', e.target.value)} autoComplete="off" data-autofocus />
      </Field>
      <Field label="Name" id="p-name" error={errors.name}>
        <input id="p-name" value={fields.name} maxLength={API_LIMITS.nameMax} onChange={(e) => update('name', e.target.value)} autoComplete="off" />
      </Field>
      <div className="form__row">
        <Field label="Price (PEN)" id="p-price" error={errors.price}>
          <input id="p-price" inputMode="decimal" value={fields.price} onChange={(e) => update('price', e.target.value)} placeholder="79.90" />
        </Field>
        <Field label="Initial stock" id="p-stock" error={errors.stock}>
          <input id="p-stock" inputMode="numeric" value={fields.stock} onChange={(e) => update('stock', e.target.value)} />
        </Field>
      </div>

      {apiError != null && (
        <InlineAlert tone="error">
          {describeError(apiError, {
            CONFLICT: 'A product with this SKU already exists.',
            INVALID_REQUEST: 'Check the SKU, name, price and stock.',
          })}
          {uncertain && ' This product may already exist. Check inventory before submitting it again.'}
        </InlineAlert>
      )}

      <div className="actions">
        <button type="button" className="btn btn--ghost" onClick={onCancel} disabled={mutation.isPending}>
          Cancel
        </button>
        <button type="submit" className="btn btn--primary" disabled={mutation.isPending}>
          {mutation.isPending ? 'Saving…' : 'Create product'}
        </button>
      </div>
    </form>
  );
}
