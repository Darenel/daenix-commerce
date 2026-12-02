import { Link } from 'react-router-dom';
import { useAllOrders, useAllProducts } from '../api/queries';
import { ORDER_STATUSES, type Order, type OrderStatus } from '../api/types';
import { ErrorState, Empty, Loading, PartialDataNote } from '../components/States';
import { StatusBadge } from '../components/StatusBadge';
import { formatDateTime, LOW_STOCK_THRESHOLD, STATUS_LABEL } from '../lib/format';
import { formatCents, formatPEN, sumCents } from '../lib/money';

export function summarizeOrders(orders: readonly Order[]) {
  const counts: Record<OrderStatus, number> = { PENDING: 0, CONFIRMED: 0, REJECTED: 0, PAID: 0 };
  const paidTotals: number[] = [];
  for (const order of orders) {
    counts[order.status] += 1;
    if (order.status === 'PAID' && order.total != null) paidTotals.push(order.total);
  }
  return { counts, paidCents: sumCents(paidTotals) };
}

export function DashboardPage() {
  const orders = useAllOrders();
  const products = useAllProducts();

  const refreshing = orders.isFetching || products.isFetching;

  return (
    <section aria-labelledby="dash-title" className="page">
      <header className="page__header">
        <div>
          <h1 id="dash-title">Dashboard</h1>
          <p className="muted">Orders and inventory in the local sandbox.</p>
        </div>
        <button
          type="button"
          className="btn btn--secondary"
          onClick={() => {
            void orders.refetch();
            void products.refetch();
          }}
          disabled={refreshing}
        >
          {refreshing ? 'Refreshing…' : 'Refresh'}
        </button>
      </header>

      <h2 className="section-title">Orders</h2>
      {orders.isPending ? (
        <Loading label="Loading orders…" />
      ) : orders.isError ? (
        <ErrorState error={orders.error} onRetry={() => void orders.refetch()} />
      ) : (
        <OrdersSummary orders={orders.data.items} complete={orders.data.complete} pages={orders.data.pages} />
      )}

      <h2 className="section-title">Low stock (≤ {LOW_STOCK_THRESHOLD} units)</h2>
      {products.isPending ? (
        <Loading label="Loading inventory…" />
      ) : products.isError ? (
        <ErrorState error={products.error} onRetry={() => void products.refetch()} />
      ) : (
        <LowStock
          items={products.data.items.filter((p) => p.stock <= LOW_STOCK_THRESHOLD).sort((a, b) => a.stock - b.stock)}
          complete={products.data.complete}
          pages={products.data.pages}
          total={products.data.items.length}
        />
      )}
    </section>
  );
}

function OrdersSummary({ orders, complete, pages }: { orders: Order[]; complete: boolean; pages: number }) {
  const { counts, paidCents } = summarizeOrders(orders);
  const recent = orders.slice(0, 5);

  return (
    <>
      <div className="cards">
        {ORDER_STATUSES.map((status) => (
          <article key={status} className={`card card--${status.toLowerCase()}`}>
            <p className="card__label">{STATUS_LABEL[status]}</p>
            <p className="card__value">{counts[status]}</p>
          </article>
        ))}
        <article className="card card--accent">
          <p className="card__label">Total paid (simulated)</p>
          <p className="card__value">{formatCents(paidCents)}</p>
          <p className="card__hint">Paid order totals in PEN</p>
        </article>
      </div>
      <PartialDataNote complete={complete} pages={pages} count={orders.length} />

      {recent.length === 0 ? (
        <Empty title="No orders yet">
          <Link to="/orders/new" className="btn btn--primary">Create the first order</Link>
        </Empty>
      ) : (
        <div className="table-wrap">
          <table>
            <caption>Recent orders</caption>
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Customer</th>
                <th scope="col">Status</th>
                <th scope="col" className="num">Total</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((order) => (
                <tr key={order.id}>
                  <td>{formatDateTime(order.createdAt)}</td>
                  <td>
                    <Link to={`/orders/${order.id}`}>{order.customer}</Link>
                  </td>
                  <td><StatusBadge status={order.status} /></td>
                  <td className="num">{formatPEN(order.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function LowStock({
  items,
  complete,
  pages,
  total,
}: {
  items: { id: string; sku: string; name: string; stock: number }[];
  complete: boolean;
  pages: number;
  total: number;
}) {
  return (
    <>
      {items.length === 0 ? (
        <Empty title="No products with low stock" />
      ) : (
        <div className="table-wrap">
          <table>
            <caption className="sr-only">Low-stock products</caption>
            <thead>
              <tr>
                <th scope="col">SKU</th>
                <th scope="col">Product</th>
                <th scope="col" className="num">Stock</th>
              </tr>
            </thead>
            <tbody>
              {items.map((p) => (
                <tr key={p.id}>
                  <td><code>{p.sku}</code></td>
                  <td>{p.name}</td>
                  <td className="num">
                    <span className={p.stock === 0 ? 'stock stock--out' : 'stock stock--low'}>{p.stock}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <PartialDataNote complete={complete} pages={pages} count={total} />
      <p>
        <Link to="/inventory">Restock in inventory →</Link>
      </p>
    </>
  );
}
