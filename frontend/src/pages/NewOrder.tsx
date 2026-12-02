import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../api/client';
import { api } from '../api/endpoints';
import { queryKeys, useAllProducts } from '../api/queries';
import { API_LIMITS, type CreateOrderInput } from '../api/types';
import { Field } from '../components/Field';
import { Empty, ErrorState, InlineAlert, Loading } from '../components/States';
import { describeError } from '../lib/errors';
import { fingerprint, resolveIntent, type OrderIntent } from '../lib/idempotency';
import { estimateTotalCents, formatCents, formatPEN } from '../lib/money';

type Fields = { customer: string; productId: string; quantity: string };
type Errors = Partial<Record<keyof Fields, string>>;

export function validateOrder(fields: Fields): { errors: Errors; input: CreateOrderInput | null } {
  const errors: Errors = {};
  const customer = fields.customer.trim();
  if (!customer) errors.customer = 'Enter the customer name (demo data only).';
  else if (customer.length > API_LIMITS.customerMax) errors.customer = `Maximum: ${API_LIMITS.customerMax} characters.`;
  if (!fields.productId) errors.productId = 'Select a product.';
  const qText = fields.quantity.trim();
  const quantity = Number(qText);
  if (!/^\d+$/.test(qText) || quantity < API_LIMITS.orderQuantityMin || quantity > API_LIMITS.orderQuantityMax) {
    errors.quantity = `Enter a whole number between ${API_LIMITS.orderQuantityMin} and ${API_LIMITS.orderQuantityMax}.`;
  }
  if (Object.keys(errors).length > 0) return { errors, input: null };
  return { errors, input: { customer, productId: fields.productId, quantity } };
}

interface Submission {
  intent: OrderIntent;
  input: CreateOrderInput;
}

export function NewOrderPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const products = useAllProducts();

  const [fields, setFields] = useState<Fields>({ customer: '', productId: '', quantity: '1' });
  const [errors, setErrors] = useState<Errors>({});
  const intentRef = useRef<OrderIntent | null>(null);
  const [lastKey, setLastKey] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: ({ intent, input }: Submission) => api.createOrder(input, intent.key),
    onSuccess: (order) => {
      intentRef.current = null;
      queryClient.setQueryData(queryKeys.order(order.id), order);
      void queryClient.invalidateQueries({ queryKey: queryKeys.orders });
      navigate(`/orders/${order.id}`, { state: { created: true } });
    },
    onError: (error) => {
      if (error instanceof ApiError && error.code === 'IDEMPOTENCY_CONFLICT') intentRef.current = null;
    },
  });

  function update<K extends keyof Fields>(key: K, value: string) {
    setFields((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }));
  }

  function submit() {
    if (mutation.isPending) return;
    const result = validateOrder(fields);
    setErrors(result.errors);
    if (!result.input) return;
    const intent = resolveIntent(intentRef.current, result.input);
    intentRef.current = intent;
    setLastKey(intent.key);
    mutation.mutate({ intent, input: result.input });
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    submit();
  }

  if (products.isPending) return <Loading label="Loading catalog…" />;
  if (products.isError) return <ErrorState error={products.error} onRetry={() => void products.refetch()} />;

  const catalog = products.data.items;
  const selected = catalog.find((p) => p.id === fields.productId);
  const qty = Number(fields.quantity);
  const validQty = Number.isInteger(qty) && qty >= 1 && qty <= API_LIMITS.orderQuantityMax;

  const apiError = mutation.error;
  const uncertain = apiError instanceof ApiError && apiError.isUncertain;
  const draft = validateOrder(fields).input;
  const sameAsFailed = draft != null && intentRef.current != null && fingerprint(draft) === intentRef.current.fingerprint;

  return (
    <section aria-labelledby="new-order-title" className="page page--narrow">
      <p><Link to="/orders">← Orders</Link></p>
      <h1 id="new-order-title">New order</h1>
      <p className="muted">
        Each order contains one product. The API accepts the order as pending, then reserves stock and calculates the total.
      </p>

      {catalog.length === 0 ? (
        <Empty title="No products in inventory">
          <Link to="/inventory" className="btn btn--primary">Go to inventory</Link>
        </Empty>
      ) : (
        <form className="form card-panel" onSubmit={onSubmit} noValidate aria-busy={mutation.isPending}>
          <Field label="Customer" id="o-customer" error={errors.customer} hint="Use a fictional customer name.">
            <input
              id="o-customer"
              value={fields.customer}
              maxLength={API_LIMITS.customerMax}
              onChange={(e) => update('customer', e.target.value)}
              autoComplete="off"
              disabled={mutation.isPending}
            />
          </Field>

          <Field label="Product" id="o-product" error={errors.productId}>
            <select id="o-product" value={fields.productId} onChange={(e) => update('productId', e.target.value)} disabled={mutation.isPending}>
              <option value="">Select…</option>
              {catalog.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.sku} — {p.name} · {formatPEN(p.price)} · stock {p.stock}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Quantity" id="o-qty" error={errors.quantity} hint={`Between ${API_LIMITS.orderQuantityMin} and ${API_LIMITS.orderQuantityMax}.`}>
            <input
              id="o-qty"
              inputMode="numeric"
              value={fields.quantity}
              onChange={(e) => update('quantity', e.target.value)}
              disabled={mutation.isPending}
            />
          </Field>

          {selected && validQty && (
            <p className="muted" aria-live="polite">
              Estimated total: {formatCents(estimateTotalCents(selected.price, qty))}
              {qty > selected.stock && ' · This quantity exceeds the available stock.'}
            </p>
          )}
          {!products.data.complete && (
            <InlineAlert tone="warning">Some products are missing from this partial catalog.</InlineAlert>
          )}

          {mutation.isError && (
            <InlineAlert tone="error">
              {describeError(apiError, {
                IDEMPOTENCY_CONFLICT: 'This key belongs to another order. The next submission will use a new key.',
                INVALID_REQUEST: 'Check the customer, product and quantity.',
                INVALID_KEY: 'The idempotency key is invalid.',
              })}
              {uncertain && sameAsFailed && (
                <> The order may already exist. Retry with the same key to get the original order.</>
              )}
              {uncertain && !sameAsFailed && <> You changed the details. The next submission will create a new order with a new key.</>}
            </InlineAlert>
          )}

          <div className="actions">
            <Link to="/orders" className="btn btn--ghost">Cancel</Link>
            <button type="submit" className="btn btn--primary" disabled={mutation.isPending}>
              {mutation.isPending ? 'Sending…' : uncertain && sameAsFailed ? 'Retry with the same key' : 'Create order'}
            </button>
          </div>

          {lastKey && (
            <p className="muted small">
              Last Idempotency-Key: <code>{lastKey}</code>
            </p>
          )}
        </form>
      )}
    </section>
  );
}
