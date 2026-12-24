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
