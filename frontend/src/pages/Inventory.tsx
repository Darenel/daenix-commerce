import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useProductsPage } from '../api/queries';
import type { Product } from '../api/types';
import { Modal } from '../components/Modal';
import { Pagination } from '../components/Pagination';
import { Empty, ErrorState, InlineAlert, SkeletonRows } from '../components/States';
import { LOW_STOCK_THRESHOLD } from '../lib/format';
import { formatPEN } from '../lib/money';
import { ProductForm } from './ProductForm';
import { RestockModal } from './RestockModal';

const PAGE_SIZES = [10, 25, 50, 100] as const;

function readInt(value: string | null, fallback: number, min: number, max: number): number {
  const n = Number(value);
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
}

export function InventoryPage() {
  const [params, setParams] = useSearchParams();
  const limit = readInt(params.get('limit'), 25, 1, 100);
  const offset = readInt(params.get('offset'), 0, 0, Number.MAX_SAFE_INTEGER);

  const query = useProductsPage({ limit, offset });
  const [creating, setCreating] = useState(false);
  const [restocking, setRestocking] = useState<Product | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function go(next: { limit?: number; offset?: number }) {
    const merged = { limit: next.limit ?? limit, offset: next.offset ?? offset };
    setParams({ limit: String(merged.limit), offset: String(merged.offset) });
  }

  const rows = query.data ?? [];

  return (
    <section aria-labelledby="inv-title" className="page">
      <header className="page__header">
        <div>
          <h1 id="inv-title">Inventory</h1>
          <p className="muted">Products sorted by SKU.</p>
        </div>
        <div className="actions">
          <button type="button" className="btn btn--ghost" onClick={() => void query.refetch()} disabled={query.isFetching}>
            {query.isFetching ? 'Refreshing…' : 'Refresh'}
          </button>
          <button type="button" className="btn btn--primary" onClick={() => { setNotice(null); setCreating(true); }}>
            New product
          </button>
        </div>
      </header>

      {notice && <InlineAlert tone="success">{notice}</InlineAlert>}

      <div className="toolbar">
        <label className="inline-field">
          Per page
          <select value={limit} onChange={(e) => go({ limit: Number(e.target.value), offset: 0 })}>
            {PAGE_SIZES.map((size) => (
              <option key={size} value={size}>{size}</option>
            ))}
          </select>
        </label>
      </div>

      {query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <div className="table-wrap" aria-busy={query.isFetching}>
          <table>
            <caption className="sr-only">Products</caption>
            <thead>
              <tr>
                <th scope="col">SKU</th>
                <th scope="col">Name</th>
                <th scope="col" className="num">Price</th>
                <th scope="col" className="num">Stock</th>
                <th scope="col"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            {query.isPending ? (
              <SkeletonRows cols={5} />
            ) : (
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id}>
                    <td><code>{p.sku}</code></td>
                    <td>{p.name}</td>
                    <td className="num">{formatPEN(p.price)}</td>
                    <td className="num">
                      <span className={p.stock === 0 ? 'stock stock--out' : p.stock <= LOW_STOCK_THRESHOLD ? 'stock stock--low' : 'stock'}>
                        {p.stock}
                      </span>
                    </td>
                    <td className="row-actions">
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        onClick={() => { setNotice(null); setRestocking(p); }}
                        aria-label={`Restock ${p.sku}`}
                      >
                        Restock
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            )}
          </table>
          {!query.isPending && rows.length === 0 && (
            <Empty title={offset === 0 ? 'No products yet' : 'No more products on this page'}>
              {offset > 0 ? (
                <button type="button" className="btn btn--ghost" onClick={() => go({ offset: 0 })}>Back to the first page</button>
              ) : (
                <button type="button" className="btn btn--primary" onClick={() => setCreating(true)}>Create product</button>
              )}
            </Empty>
          )}
        </div>
      )}

      <Pagination
        label="Inventory pagination"
        limit={limit}
        offset={offset}
        received={rows.length}
        onChange={(next) => go({ offset: next })}
        disabled={query.isFetching}
      />

      {creating && (
        <Modal title="New product" onClose={() => setCreating(false)}>
          <ProductForm
            onCancel={() => setCreating(false)}
            onCreated={(product) => {
              setCreating(false);
              setNotice(`Product ${product.sku} created.`);
            }}
          />
        </Modal>
      )}

      {restocking && (
        <RestockModal
          product={restocking}
          onClose={() => setRestocking(null)}
          onDone={(updated) => {
            setRestocking(null);
            setNotice(`Stock for ${updated.sku} updated to ${updated.stock}.`);
          }}
        />
      )}
    </section>
  );
}
