import { request, toQuery } from './client';
import type {
  CreateOrderInput,
  Notification,
  Order,
  OrderDetail,
  PageParams,
  Product,
  ProductInput,
  Uuid,
} from './types';

const id = (value: Uuid) => encodeURIComponent(value);

export const api = {
  listProducts: (page: PageParams, signal?: AbortSignal) =>
    request<Product[]>(`/products${toQuery({ limit: page.limit, offset: page.offset })}`, { signal }),

  createProduct: (input: ProductInput) =>
    request<Product>('/products', { method: 'POST', body: input }),

  restockProduct: (productId: Uuid, quantity: number) =>
    request<Product>(`/products/${id(productId)}/restocks`, { method: 'POST', body: { quantity } }),

  listOrders: (page: PageParams, signal?: AbortSignal) =>
    request<Order[]>(`/orders${toQuery({ limit: page.limit, offset: page.offset })}`, { signal }),

  getOrderDetail: (orderId: Uuid, signal?: AbortSignal) =>
    request<OrderDetail>(`/orders/${id(orderId)}/detail`, { signal }),

  createOrder: (input: CreateOrderInput, idempotencyKey: string) =>
    request<Order>('/orders', {
      method: 'POST',
      body: { customer: input.customer, productId: input.productId, quantity: input.quantity },
      headers: { 'Idempotency-Key': idempotencyKey },
    }),

  paySimulated: (orderId: Uuid) =>
    request<Order>(`/orders/${id(orderId)}/simulated-payment`, { method: 'POST' }),

  listNotifications: (page: PageParams, signal?: AbortSignal) =>
    request<Notification[]>(`/notifications${toQuery({ limit: page.limit, offset: page.offset })}`, { signal }),
};
