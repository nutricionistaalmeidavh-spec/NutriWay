export type Page<T> = { items: T[]; nextOffset?: number };
export function pageOffset(url: URL) {
  const n = Number(url.searchParams.get('offset'));
  return Number.isSafeInteger(n) && n > 0 ? n : 0;
}
export function page<T>(items: T[], offset: number, size = 200): Page<T> {
  return items.length > size ? { items: items.slice(0, size), nextOffset: offset + size } : { items };
}
export async function collectPages<T>(path: string, read: (url: string) => Promise<Page<T>>) {
  const items: T[] = [];
  let offset = 0;
  for (;;) {
    const part = await read(offset ? path + (path.includes('?') ? '&' : '?') + 'offset=' + offset : path);
    items.push(...part.items);
    if (part.nextOffset === undefined) return { items };
    if (!Number.isSafeInteger(part.nextOffset) || part.nextOffset <= offset || !part.items.length)
      throw Error('Paginação inválida');
    offset = part.nextOffset;
  }
}
