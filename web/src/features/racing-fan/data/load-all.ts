import "server-only";
import { loadRows, type Loaded } from "@core/data/safe";
import { PAGE_READ } from "../config/limits";

type Page = (from: number, to: number) => Parameters<typeof loadRows>[0];
/** Every row, a page at a time: the database cuts one long answer short without saying so. The question must have a fixed order. */
export async function loadAll<T>(page: Page): Promise<Loaded<T>> {
  const rows: T[] = [];
  for (;;) {
    const r = await loadRows<T>(page(rows.length, rows.length + PAGE_READ - 1));
    if (r.state !== "ok") return { rows: [], state: r.state };
    rows.push(...r.rows);
    if (r.rows.length < PAGE_READ) return { rows, state: "ok" };
  }
}
