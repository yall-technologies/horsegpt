// Things kept on the phone until the server has them (runs, judge scores, gate check-ins). No imports: tests load it.

/** What was stored, or an empty list when there is nothing or it can't be read. */
export function parseQueue<T>(raw: string | null): T[] {
  try {
    const v: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(v) ? (v as T[]) : [];
  } catch {
    return [];
  }
}

/** Adds items; a newer item takes the place of an older one with the same key. */
export function addToQueue<T>(queue: T[], items: T[], keyOf: (x: T) => string): T[] {
  const fresh = new Set(items.map(keyOf));
  return [...queue.filter((x) => !fresh.has(keyOf(x))), ...items];
}

/** Takes out what the server has answered for, by each item's own id. A newer item with the same key stays. */
export function dropSent<T>(queue: T[], sent: string[], idOf: (x: T) => string): T[] {
  const gone = new Set(sent);
  return queue.filter((x) => !gone.has(idOf(x)));
}
