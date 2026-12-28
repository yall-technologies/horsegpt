import "server-only";
import { readBatches } from "./batches";

// Results from a table or database function that may not exist yet (another thread is building the backend).
// "missing" = the table/function isn't there: screens show their empty state, never an error.
// "error" = it exists but the call failed: screens show their error state.
export type Loaded<T> = { rows: T[]; state: "ok" | "missing" | "error" };

type PgResult = { data: unknown; error: { code?: string; message?: string } | null };

const MISSING = new Set(["PGRST202", "PGRST205", "PGRST204", "42P01", "42883", "42703"]);

export function isMissing(error: { code?: string; message?: string } | null | undefined) {
  if (!error) return false;
  if (error.code && MISSING.has(error.code)) return true;
  return /does not exist|could not find the (function|table)|schema cache/i.test(error.message ?? "");
}

export async function loadRows<T>(call: PromiseLike<PgResult>): Promise<Loaded<T>> {
  try {
    const { data, error } = await call;
    if (error) return { rows: [], state: isMissing(error) ? "missing" : "error" };
    return { rows: Array.isArray(data) ? (data as T[]) : data == null ? [] : [data as T], state: "ok" };
  } catch {
    return { rows: [], state: "error" };
  }
}

/** Every row of a list that can grow past what one answer holds. Order it down to a column that never repeats, so no row is missed between two batches. */
export const loadAll = <T>(call: (from: number, to: number) => PromiseLike<PgResult>): Promise<Loaded<T>> =>
  readBatches<T>((from, to) => loadRows<T>(call(from, to)));
