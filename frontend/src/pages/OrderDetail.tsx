import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../api/client';
import { api } from '../api/endpoints';
import { queryKeys, useAllProducts } from '../api/queries';
import type { Order, Product } from '../api/types';
import type { Collected } from '../api/fetchAll';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ErrorState, InlineAlert, Loading } from '../components/States';
import { StatusBadge } from '../components/StatusBadge';
import { describeError } from '../lib/errors';
import { formatDateTime } from '../lib/format';
import { formatPEN } from '../lib/money';
import { nextPollInterval, POLL_INTERVAL_MS, POLL_TIMEOUT_MS } from '../lib/polling';

export type RejectionReason = 'PRODUCT_MISSING' | 'INSUFFICIENT_STOCK' | 'UNKNOWN';

export function inferRejection(order: Order, catalog: Collected<Product> | undefined): RejectionReason {
  if (!catalog) return 'UNKNOWN';
  const found = catalog.items.some((p) => p.id === order.productId);
  if (found) return 'INSUFFICIENT_STOCK';
  return catalog.complete ? 'PRODUCT_MISSING' : 'UNKNOWN';
}

export function OrderDetailPage() {
  const { id = '' } = useParams();
  const location = useLocation();
  const justCreated = Boolean((location.state as { created?: boolean } | null)?.created);
  const queryClient = useQueryClient();
  const products = useAllProducts();

  const [pollStart, setPollStart] = useState(() => Date.now());
  const [timedOut, setTimedOut] = useState(false);

  const query = useQuery({
    queryKey: queryKeys.order(id),
    queryFn: ({ signal }) => api.getOrder(id, signal),
    enabled: id !== '',
    refetchInterval: (q) => (timedOut ? false : nextPollInterval(q.state.data?.status, pollStart, Date.now())),
  });

  const status = query.data?.status;

  useEffect(() => {
    if (status !== 'PENDING') {
      setTimedOut(false);
      return;
    }
    const remaining = POLL_TIMEOUT_MS - (Date.now() - pollStart);
    if (remaining <= 0) {
      setTimedOut(true);
      return;
    }
    setTimedOut(false);
    const timer = setTimeout(() => setTimedOut(true), remaining);
    return () => clearTimeout(timer);
  }, [status, pollStart]);

  const previousStatus = useRef(status);
  useEffect(() => {
    const before = previousStatus.current;
    previousStatus.current = status;
    if (before === 'PENDING' && status && status !== 'PENDING') {
      void queryClient.invalidateQueries({ queryKey: queryKeys.ordersAll });
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications });
      void queryClient.invalidateQueries({ queryKey: queryKeys.products });
    }
  }, [status, queryClient]);

  const [confirmingPay, setConfirmingPay] = useState(false);
  const pay = useMutation({
    mutationFn: () => api.paySimulated(id),
    onSuccess: (order) => {
      queryClient.setQueryData(queryKeys.order(order.id), order);
      void queryClient.invalidateQueries({ queryKey: queryKeys.ordersAll });
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications });
      setConfirmingPay(false);
    },
  });

  if (query.isPending) return <Loading label="Loading order…" />;
  if (query.isError) {
    const notFound = query.error instanceof ApiError && (query.error.status === 404 || query.error.status === 400);
    return (
      <section className="page page--narrow">
        <p><Link to="/orders">← Orders</Link></p>
        <ErrorState
          title={notFound ? 'Order not found' : 'Could not load the order'}
          error={query.error}
          byCode={{ NOT_FOUND: 'No order exists with this ID.', INVALID_REQUEST: 'The order ID must be a valid UUID.' }}
          onRetry={notFound ? undefined : () => void query.refetch()}
        />
      </section>
    );
  }

  const order = query.data;
  const product = products.data?.items.find((p) => p.id === order.productId);

  return (
    <section aria-labelledby="order-title" className="page page--narrow">
      <p><Link to="/orders">← Orders</Link></p>
      <header className="page__header">
        <div>
          <h1 id="order-title">Order <code className="title-code">{order.id.slice(0, 8)}</code></h1>
          <p className="muted small"><code>{order.id}</code></p>
        </div>
        <StatusBadge status={order.status} />
      </header>

      {justCreated && order.status === 'PENDING' && (
        <InlineAlert tone="info">Order accepted (202). Waiting for inventory to reserve stock.</InlineAlert>
      )}

      <dl className="details card-panel">
        <div><dt>Customer</dt><dd>{order.customer}</dd></div>
        <div>
          <dt>Product</dt>
          <dd>
            {product ? `${product.sku} · ${product.name}` : products.isPending ? 'Loading…' : <code>{order.productId}</code>}
          </dd>
        </div>
        <div><dt>Quantity</dt><dd>{order.quantity}</dd></div>
        <div><dt>Total</dt><dd>{order.total == null ? <span className="muted">Awaiting calculation</span> : formatPEN(order.total)}</dd></div>
        <div><dt>Created</dt><dd>{formatDateTime(order.createdAt)}</dd></div>
      </dl>

      <div aria-live="polite">
        {order.status === 'PENDING' && !timedOut && (
          <div className="status-panel status-panel--pending">
            <span className="spinner" aria-hidden="true" />
            <div>
              <p><strong>Reserving stock…</strong></p>
              <p className="muted small">Checking status every {POLL_INTERVAL_MS / 1000} s{query.isFetching ? ' · updating' : ''}.</p>
            </div>
          </div>
        )}

        {order.status === 'PENDING' && timedOut && (
          <div className="status-panel status-panel--waiting">
            <div>
              <p><strong>Still pending after {POLL_TIMEOUT_MS / 1000} s.</strong></p>
              <p>
                Automatic checks have stopped. The order <strong>may still be processed</strong>. Stock reservation can take longer while a service is restarting.
              </p>
              <div className="actions">
                <button type="button" className="btn btn--secondary" onClick={() => void query.refetch()} disabled={query.isFetching}>
                  {query.isFetching ? 'Checking…' : 'Check now'}
                </button>
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => {
                    setPollStart(Date.now());
                    void query.refetch();
                  }}
                >
                  Keep waiting
                </button>
              </div>
            </div>
          </div>
        )}

        {order.status === 'CONFIRMED' && (
          <div className="status-panel status-panel--confirmed">
            <div>
              <p><strong>Stock reserved.</strong> Order total: {formatPEN(order.total)}.</p>
              <p className="muted small">The simulated payment records the order as paid without charging a card.</p>
              <button type="button" className="btn btn--primary" onClick={() => { pay.reset(); setConfirmingPay(true); }}>
                Record simulated payment
              </button>
            </div>
          </div>
        )}

        {order.status === 'REJECTED' && <RejectedPanel reason={inferRejection(order, products.data)} />}

        {order.status === 'PAID' && (
          <div className="status-panel status-panel--paid" role="status">
            <div>
              <p><strong>Simulated payment recorded.</strong> This order is marked paid for {formatPEN(order.total)}.</p>
              <p className="muted small">The payment notification will appear after the event is processed.</p>
            </div>
          </div>
        )}
      </div>

      <p className="muted small">
        <Link to="/notifications">View notifications</Link> (updates can take a few seconds).
      </p>

      {confirmingPay && (
        <ConfirmDialog
          title="Confirm simulated payment"
          confirmLabel="Mark as paid (simulated)"
          busy={pay.isPending}
          onCancel={() => setConfirmingPay(false)}
          onConfirm={() => pay.mutate()}
          error={
            pay.isError ? (
              <InlineAlert tone="error">
                {describeError(pay.error, {
                  INVALID_STATUS: 'This order is no longer confirmed. Refresh to see its current status.',
                  NOT_FOUND: 'Order not found.',
                })}
                {pay.error instanceof ApiError && pay.error.isUncertain && ' You can retry. Recording payment again returns the same paid order.'}
              </InlineAlert>
            ) : undefined
          }
        >
          <p>
            Mark order <code>{order.id.slice(0, 8)}</code> as paid for <strong>{formatPEN(order.total)}</strong>.
          </p>
          <p className="muted small">This is a simulation: no card details are needed and no charge is made.</p>
        </ConfirmDialog>
      )}
    </section>
  );
}

function RejectedPanel({ reason }: { reason: RejectionReason }) {
  return (
    <div className="status-panel status-panel--rejected" role="status">
      <div>
        <p><strong>Order rejected.</strong></p>
        {reason === 'INSUFFICIENT_STOCK' && (
          <p>Inventory did not have enough stock to fill this order.</p>
        )}
        {reason === 'PRODUCT_MISSING' && <p>The product is missing from inventory.</p>}
        {reason === 'UNKNOWN' && <p>Insufficient stock or missing product.</p>}
        <p className="muted small">
          The reason is inferred from the current catalog. No stock was deducted and no total was calculated.
        </p>
      </div>
    </div>
  );
}
