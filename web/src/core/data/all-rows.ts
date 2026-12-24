import type { Loaded } from "./safe";

const PAGE_ROWS = 1000;

// Supabase cuts any answer off at its own row limit and says nothing about it. A list that must be whole reads page
// after page: it stops at the first page shorter than the one before, so a lower limit on the server is found too.
// The query needs a fixed order. A failed page fails the whole list, so a screen never shows part of it as all of it.
export async function loadAllRows<T>(page: (from: number, to: number) => Promise<Loaded<T>>): Promise<Loaded<T>> {
  const rows: T[] = [];
  let last = 0;
  for (;;) {
    const next = await page(rows.length, rows.length + PAGE_ROWS - 1);
    if (next.state !== "ok") return { rows: [], state: next.state };
    rows.push(...next.rows);
    if (next.rows.length === 0 || next.rows.length < last) return { rows, state: "ok" };
    last = next.rows.length;
  }
}
