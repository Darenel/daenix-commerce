import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useAllOrders, useAllProducts } from '../api/queries';
import { ORDER_STATUSES, type Order, type OrderStatus, type Product } from '../api/types';
import { Empty, ErrorState, PartialDataNote, SkeletonRows } from '../components/States';
import { StatusBadge } from '../components/StatusBadge';
import { formatDateTime, shortId, STATUS_LABEL } from '../lib/format';
import { formatPEN } from '../lib/money';

const PAGE_SIZE = 20;

export interface OrderFilter {
  text: string;
  status: OrderStatus | 'ALL';
}

export function filterOrders(orders: readonly Order[], products: ReadonlyMap<string, Product>, filter: OrderFilter): Order[] {
  const needle = filter.text.trim().toLowerCase();
  return orders.filter((order) => {
    if (filter.status !== 'ALL' && order.status !== filter.status) return false;
    if (!needle) return true;
    const product = products.get(order.productId);
    return [order.customer, order.id, product?.sku ?? '', product?.name ?? '']
      .some((value) => value.toLowerCase().includes(needle));
  });
}

export function OrdersPage() {
  const orders = useAllOrders();
  const products = useAllProducts();
  const [draft, setDraft] = useState<OrderFilter>({ text: '', status: 'ALL' });
  const [applied, setApplied] = useState<OrderFilter>({ text: '', status: 'ALL' });
  const [page, setPage] = useState(0);

  const productMap = useMemo(
    () => new Map((products.data?.items ?? []).map((p) => [p.id, p] as const)),
    [products.data],
  );

  const filtered = useMemo(
    () => filterOrders(orders.data?.items ?? [], productMap, applied),
    [orders.data, productMap, applied],
  );
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const visible = filtered.slice(currentPage * PAGE_SIZE, currentPage * PAGE_SIZE + PAGE_SIZE);
  const isFiltering = applied.text.trim() !== '' || applied.status !== 'ALL';

  function onSearch(event: FormEvent) {
    event.preventDefault();
    setApplied(draft);
    setPage(0);
  }

  function onClear() {
    const empty: OrderFilter = { text: '', status: 'ALL' };
    setDraft(empty);
    setApplied(empty);
    setPage(0);
  }

  return (
    <section aria-labelledby="orders-title" className="page">
      <header className="page__header">
        <div>
          <h1 id="orders-title">Orders</h1>
          <p className="muted">Orders, newest first.</p>
        </div>
        <div className="actions">
          <button type="button" className="btn btn--ghost" onClick={() => void orders.refetch()} disabled={orders.isFetching}>
            {orders.isFetching ? 'Refreshing…' : 'Refresh'}
          </button>
          <Link to="/orders/new" className="btn btn--primary">New order</Link>
        </div>
      </header>

      <form className="search" role="search" onSubmit={onSearch} aria-label="Search local orders">
        <label className="inline-field grow">
          <span>Search</span>
          <input
            type="search"
            value={draft.text}
            onChange={(e) => setDraft((d) => ({ ...d, text: e.target.value }))}
            placeholder="Customer, order ID, SKU or product"
          />
        </label>
        <label className="inline-field">
          <span>Status</span>
          <select value={draft.status} onChange={(e) => setDraft((d) => ({ ...d, status: e.target.value as OrderFilter['status'] }))}>
            <option value="ALL">All</option>
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>{STATUS_LABEL[s]}</option>
            ))}
          </select>
        </label>
        <button type="submit" className="btn btn--secondary">Search</button>
        {isFiltering && (
          <button type="button" className="btn btn--ghost" onClick={onClear}>Clear</button>
        )}
      </form>
      <p className="muted small">
        Search filters orders already loaded in this browser.
      </p>

      {orders.isError ? (
        <ErrorState error={orders.error} onRetry={() => void orders.refetch()} />
      ) : (
        <>
          <div className="table-wrap" aria-busy={orders.isFetching}>
            <table>
              <caption className="sr-only">Order list</caption>
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Order</th>
                  <th scope="col">Customer</th>
                  <th scope="col">Product</th>
                  <th scope="col" className="num">Qty.</th>
                  <th scope="col">Status</th>
                  <th scope="col" className="num">Total</th>
                </tr>
              </thead>
              {orders.isPending ? (
                <SkeletonRows cols={7} />
              ) : (
                <tbody>
                  {visible.map((order) => {
                    const product = productMap.get(order.productId);
                    return (
                      <tr key={order.id}>
                        <td>{formatDateTime(order.createdAt)}</td>
                        <td>
                          <Link to={`/orders/${order.id}`} aria-label={`View order ${order.id}`}>
                            <code>{shortId(order.id)}</code>
                          </Link>
                        </td>
                        <td>{order.customer}</td>
                        <td>{product ? `${product.sku} · ${product.name}` : <span className="muted">{shortId(order.productId)}</span>}</td>
                        <td className="num">{order.quantity}</td>
                        <td><StatusBadge status={order.status} /></td>
                        <td className="num">{formatPEN(order.total)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              )}
            </table>
            {!orders.isPending && visible.length === 0 && (
              <Empty title={isFiltering ? 'No matching orders' : 'No orders yet'}>
                {isFiltering ? (
                  <button type="button" className="btn btn--ghost" onClick={onClear}>Clear search</button>
                ) : (
                  <Link to="/orders/new" className="btn btn--primary">Create order</Link>
                )}
              </Empty>
            )}
          </div>

          {orders.data && (
            <>
              <nav className="pagination" aria-label="Order pagination">
                <span className="muted small">
                  {filtered.length} results{isFiltering ? ` of ${orders.data.items.length}` : ''} · page {currentPage + 1} of {pageCount}
                </span>
                <div className="actions">
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => setPage(currentPage - 1)} disabled={currentPage === 0}>
                    ← Previous
                  </button>
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => setPage(currentPage + 1)} disabled={currentPage >= pageCount - 1}>
                    Next →
                  </button>
                </div>
              </nav>
              <PartialDataNote complete={orders.data.complete} pages={orders.data.pages} count={orders.data.items.length} />
            </>
          )}
        </>
      )}
    </section>
  );
}
