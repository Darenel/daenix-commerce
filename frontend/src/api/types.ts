
export type Uuid = string;
export type IsoDateTime = string;

export type OrderStatus = 'PENDING' | 'CONFIRMED' | 'REJECTED' | 'PAID';
export const ORDER_STATUSES: readonly OrderStatus[] = ['PENDING', 'CONFIRMED', 'REJECTED', 'PAID'];

export interface Product {
  id: Uuid;
  sku: string;
  name: string;
  price: number;
  stock: number;
}

export interface ProductInput {
  sku: string;
  name: string;
  price: number;
  stock?: number;
}

export interface RestockInput {
  quantity: number;
}

export interface Order {
  id: Uuid;
  customer: string;
  productId: Uuid;
  quantity: number;
  status: OrderStatus;
  total: number | null;
  createdAt: IsoDateTime;
}

export interface OrderDetail {
  order: Order;
  product: Product | null;
  productState: 'AVAILABLE' | 'MISSING' | 'UNAVAILABLE';
}

export interface CreateOrderInput {
  customer: string;
  productId: Uuid;
  quantity: number;
}

export interface Notification {
  id: Uuid;
  orderId: Uuid;
  status: OrderStatus;
  message: string;
  createdAt: IsoDateTime;
}

export interface ApiErrorBody {
  code: string;
  message: string;
}

export type ApiErrorCode =
  | 'INVALID_REQUEST'
  | 'INVALID_KEY'
  | 'NOT_FOUND'
  | 'IDEMPOTENCY_CONFLICT'
  | 'INVALID_STATUS'
  | 'CONFLICT';

export interface PageParams {
  limit: number;
  offset: number;
}

export const API_LIMITS = {
  pageMax: 100,
  customerMax: 120,
  orderQuantityMin: 1,
  orderQuantityMax: 100,
  skuMax: 50,
  nameMax: 160,
  stockMax: 1_000_000,
  restockMax: 100_000,
  priceIntegerDigits: 10,
} as const;
