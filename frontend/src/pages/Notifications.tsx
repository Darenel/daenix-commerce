import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useNotificationsPage } from '../api/queries';
import { Pagination } from '../components/Pagination';
import { Empty, ErrorState, InlineAlert, SkeletonRows } from '../components/States';
import { StatusBadge } from '../components/StatusBadge';
import { formatDateTime, shortId } from '../lib/format';

const LIMIT = 50;

export function NotificationsPage() {
  const [offset, setOffset] = useState(0);
  const query = useNotificationsPage({ limit: LIMIT, offset });
  const rows = query.data ?? [];
  const updatedAt = query.dataUpdatedAt ? new Date(query.dataUpdatedAt) : null;

  return (
    <section aria-labelledby="notif-title" className="page">
      <header className="page__header">
        <div>
          <h1 id="notif-title">Notifications</h1>
          <p className="muted">One notification per order status change.</p>
        </div>
        <button type="button" className="btn btn--secondary" onClick={() => void query.refetch()} disabled={query.isFetching}>
          {query.isFetching ? 'Refreshing…' : 'Refresh'}
        </button>
      </header>

      <InlineAlert tone="info">
        Notifications arrive after Kafka processes each status change. Select <strong>Refresh</strong> to check again.
        {updatedAt && (
          <> Last checked: {updatedAt.toLocaleTimeString('en-US')}.</>
        )}
      </InlineAlert>

      {query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <div className="table-wrap" aria-busy={query.isFetching}>
          <table>
            <caption className="sr-only">Notifications</caption>
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Status</th>
                <th scope="col">Message</th>
                <th scope="col">Order</th>
              </tr>
            </thead>
            {query.isPending ? (
              <SkeletonRows cols={4} />
            ) : (
              <tbody>
                {rows.map((n) => (
                  <tr key={n.id}>
                    <td>{formatDateTime(n.createdAt)}</td>
                    <td><StatusBadge status={n.status} /></td>
                    <td>{n.message}</td>
                    <td>
                      <Link to={`/orders/${n.orderId}`} aria-label={`View order ${n.orderId}`}>
                        <code>{shortId(n.orderId)}</code> →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            )}
          </table>
          {!query.isPending && rows.length === 0 && (
            <Empty title={offset === 0 ? 'No notifications yet' : 'No more notifications'}>
              {offset === 0 ? (
                <p className="muted">Notifications appear when an order is confirmed, rejected or paid.</p>
              ) : (
                <button type="button" className="btn btn--ghost" onClick={() => setOffset(0)}>Back to first page</button>
              )}
            </Empty>
          )}
        </div>
      )}

      <Pagination
        label="Notification pagination"
        limit={LIMIT}
        offset={offset}
        received={rows.length}
        onChange={setOffset}
        disabled={query.isFetching}
      />
    </section>
  );
}
