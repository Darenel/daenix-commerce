import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { vi } from 'vitest';


export interface FetchCall {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
}

type Reply = { status: number; body?: unknown } | Error;
type Handler = (call: FetchCall) => Reply | undefined;

export function mockFetch(handler: Handler) {
  const calls: FetchCall[] = [];
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const call: FetchCall = {
      url: String(input),
      method: init?.method ?? 'GET',
      headers: { ...((init?.headers as Record<string, string> | undefined) ?? {}) },
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
    };
    calls.push(call);
    const reply = handler(call);
    if (!reply) throw new Error(`No handler for ${call.method} ${call.url}`);
    if (reply instanceof Error) throw reply;
    const text = reply.body === undefined ? '' : JSON.stringify(reply.body);
    return {
      ok: reply.status >= 200 && reply.status < 300,
      status: reply.status,
      text: async () => text,
    } as unknown as Response;
  });
  vi.stubGlobal('fetch', fn);
  return { calls, fn };
}

export function renderRoute(
  ui: ReactElement,
  { path, url, extraRoutes = [] }: { path: string; url: string; extraRoutes?: { path: string; element: ReactElement }[] },
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path={path} element={ui} />
          {extraRoutes.map((r) => (
            <Route key={r.path} path={r.path} element={r.element} />
          ))}
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

export const PRODUCTS = [
  { id: '20000000-0000-0000-0000-000000000001', sku: 'DEMO-BB-01', name: 'Blind Box Demo', price: 79.0, stock: 20 },
  { id: '20000000-0000-0000-0000-000000000002', sku: 'DEMO-BB-02', name: 'Collectible Demo', price: 89.0, stock: 10 },
];
