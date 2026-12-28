/** The database hands over at most this many rows for one question. */
export const BATCH = 1000;

type Part<T> = { rows: T[]; state: "ok" | "missing" | "error" };

/** Asks batch after batch until one comes back short. One that fails fails the whole list, so a cut list is never shown as the full one. */
export async function readBatches<T>(part: (from: number, to: number) => Promise<Part<T>>): Promise<Part<T>> {
  const rows: T[] = [];
  for (;;) {
    const next = await part(rows.length, rows.length + BATCH - 1);
    if (next.state !== "ok") return { rows: [], state: next.state };
    rows.push(...next.rows);
    if (next.rows.length < BATCH) return { rows, state: "ok" };
  }
}
