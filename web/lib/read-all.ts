type Chunk<T> = { ok: true; data: T[] } | { ok: false; error: string; offline: boolean };

/** Reads a long list chunk by chunk until a short one. A failed chunk, or a list longer than `most`, fails the whole read: a total is never short without saying so. */
export async function readAll<T>(read: (limit: number, offset: number) => Promise<Chunk<T>>, chunk: number, most: number): Promise<Chunk<T>> {
  const out: T[] = [];
  for (let at = 0; at < most; at += chunk) {
    const r = await read(chunk, at);
    if (!r.ok) return r;
    out.push(...r.data);
    if (r.data.length < chunk) return { ok: true, data: out };
  }
  return { ok: false, error: "There are more results here than one page can add up.", offline: false };
}

/** Reads a list whose every line says how many there are in all: the first chunk, then the rest side by side. Ends in an error when fewer came back than it counts. */
export async function readCounted<T extends { total: number }>(read: (limit: number, offset: number) => Promise<Chunk<T>>, chunk: number): Promise<Chunk<T>> {
  const first = await read(chunk, 0);
  if (!first.ok) return first;
  const total = first.data[0]?.total ?? 0;
  const rest = await Promise.all(Array.from({ length: Math.max(0, Math.ceil(total / chunk) - 1) }, (_, i) => read(chunk, (i + 1) * chunk)));
  const out = [...first.data];
  for (const r of rest) {
    if (!r.ok) return r;
    out.push(...r.data);
  }
  return out.length === total ? { ok: true, data: out } : { ok: false, error: "Some results didn't load. Try again in a minute.", offline: false };
}
