import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../api/client';
import { api } from '../api/endpoints';
import { queryKeys } from '../api/queries';
import { API_LIMITS, type Product } from '../api/types';
import { Field } from '../components/Field';
import { Modal } from '../components/Modal';
import { InlineAlert } from '../components/States';
import { describeError } from '../lib/errors';

export function parseRestockQuantity(raw: string): number | null {
  const text = raw.trim();
  if (!/^\d+$/.test(text)) return null;
  const value = Number(text);
  return value >= 1 && value <= API_LIMITS.restockMax ? value : null;
}

export function RestockModal({
  product,
  onClose,
  onDone,
}: {
  product: Product;
  onClose: () => void;
  onDone: (updated: Product) => void;
}) {
  const queryClient = useQueryClient();
  const [raw, setRaw] = useState('');
  const [error, setError] = useState<string | undefined>();

  const mutation = useMutation({
    mutationFn: (quantity: number) => api.restockProduct(product.id, quantity),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.products });
      onDone(updated);
    },
  });

  const quantity = parseRestockQuantity(raw);
  const uncertain = mutation.error instanceof ApiError && mutation.error.isUncertain;

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (mutation.isPending) return;
    if (quantity == null) {
      setError(`Enter a whole number between 1 and ${API_LIMITS.restockMax.toLocaleString('en-US')}.`);
      return;
    }
    setError(undefined);
    mutation.mutate(quantity);
  }

  return (
    <Modal title={`Restock ${product.sku}`} onClose={onClose} dismissable={!mutation.isPending}>
      <form className="form" onSubmit={onSubmit} noValidate aria-busy={mutation.isPending}>
        <p>
          <strong>{product.name}</strong> · current stock <strong>{product.stock}</strong>
        </p>
        <Field label="Units to add" id="restock-qty" error={error}>
          <input
            id="restock-qty"
            inputMode="numeric"
            value={raw}
            onChange={(e) => {
              setRaw(e.target.value);
              setError(undefined);
            }}
            disabled={mutation.isPending}
            data-autofocus
          />
        </Field>
        {quantity != null && (
          <p className="muted" aria-live="polite">
            Stock after restock: {product.stock} + {quantity} = <strong>{product.stock + quantity}</strong>
          </p>
        )}

        {mutation.isError && (
          <InlineAlert tone={uncertain ? 'warning' : 'error'}>
            {describeError(mutation.error, { NOT_FOUND: 'This product is no longer in inventory.' })}
            {uncertain && (
              <>
                {' '}
                The restock may have been applied. Close this dialog and check the stock before trying again.
              </>
            )}
          </InlineAlert>
        )}

        <div className="actions">
          <button type="button" className="btn btn--ghost" onClick={onClose} disabled={mutation.isPending}>
            {mutation.isError ? 'Close and check inventory' : 'Cancel'}
          </button>
          <button type="submit" className="btn btn--primary" disabled={mutation.isPending || mutation.isError}>
            {mutation.isPending ? 'Restocking…' : 'Confirm restock'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
