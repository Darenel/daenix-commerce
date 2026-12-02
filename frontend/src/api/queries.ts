import { keepPreviousData, QueryClient, useQuery } from '@tanstack/react-query';
import { ApiError } from './client';
import { api } from './endpoints';
import { fetchAllPages } from './fetchAll';
import type { PageParams } from './types';

export const queryKeys = {
  products: ['products'] as const,
  productsPage: (page: PageParams) => ['products', 'page', page.limit, page.offset] as const,
  productsAll: ['products', 'all'] as const,
  orders: ['orders'] as const,
  ordersAll: ['orders', 'all'] as const,
  order: (id: string) => ['orders', 'detail', id] as const,
  notifications: ['notifications'] as const,
  notificationsPage: (page: PageParams) => ['notifications', 'page', page.limit, page.offset] as const,
};

export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  return error.isUncertain && failureCount < 2;
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 10_000,
        retry: shouldRetryQuery,
        refetchOnWindowFocus: true,
      },
      mutations: {
        retry: false,
      },
    },
  });
}

export function useProductsPage(page: PageParams) {
  return useQuery({
    queryKey: queryKeys.productsPage(page),
    queryFn: ({ signal }) => api.listProducts(page, signal),
    placeholderData: keepPreviousData,
  });
}

export function useAllProducts() {
  return useQuery({
    queryKey: queryKeys.productsAll,
    queryFn: ({ signal }) => fetchAllPages(api.listProducts, { signal }),
  });
}

export function useAllOrders() {
  return useQuery({
    queryKey: queryKeys.ordersAll,
    queryFn: ({ signal }) => fetchAllPages(api.listOrders, { signal }),
  });
}

export function useNotificationsPage(page: PageParams) {
  return useQuery({
    queryKey: queryKeys.notificationsPage(page),
    queryFn: ({ signal }) => api.listNotifications(page, signal),
    placeholderData: keepPreviousData,
  });
}
