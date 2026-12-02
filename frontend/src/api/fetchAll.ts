import { API_LIMITS, type PageParams } from './types';

export interface Collected<T> {
  items: T[];
  complete: boolean;
  pages: number;
}

export const MAX_PAGES = 50;

export async function fetchAllPages<T extends { id: string }>(
  fetchPage: (page: PageParams, signal?: AbortSignal) => Promise<T[]>,
  options: { maxPages?: number; signal?: AbortSignal } = {},
): Promise<Collected<T>> {
  const maxPages = options.maxPages ?? MAX_PAGES;
  const limit = API_LIMITS.pageMax;
  const seen = new Map<string, T>();
  let pages = 0;

  for (let offset = 0; pages < maxPages; offset += limit) {
    const page = await fetchPage({ limit, offset }, options.signal);
    pages += 1;
    for (const item of page) {
      if (!seen.has(item.id)) seen.set(item.id, item);
    }
    if (page.length < limit) {
      return { items: [...seen.values()], complete: true, pages };
    }
  }
  return { items: [...seen.values()], complete: false, pages };
}
