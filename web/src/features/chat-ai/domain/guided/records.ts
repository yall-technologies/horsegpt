// What the answer cards are built from: the member's own records, part by part, as the loader read them.
import type { Horse, CareRecord } from "../../../../../lib/data/care.ts";
import type { Expense } from "../../../../../lib/data/money.ts";
import type { Goal, TrainingLog } from "../../../../../lib/data/ride.ts";
import type { Stock, UseRow } from "../../../../../lib/data/stock.ts";
import type { Reading } from "../../../../../lib/vitals.ts";

export type { Horse, CareRecord, Expense, Goal, TrainingLog, Stock, UseRow, Reading };

/** `failed`: it could not be read. `cut`: it hit the row limit, so it may not be all of it. */
export type Part<T> = { rows: T[]; failed: boolean; cut: boolean };
/** A part that was only read between two days (both ends included). */
export type Ranged<T> = Part<T> & { start: string; end: string };

export type CalendarEntry = {
  id: string; title: string; kind: string; area: string; on: string; status: "open" | "done" | "skipped";
  /** The care record kind it will write, when the database knows it. */
  recordKind: string | null;
  /** Every horse it covers. Empty = the whole barn. */
  horseIds: string[];
};

/** A part that is missing was not read, so no card says anything about it. */
export type MyRecords = {
  horses: Part<Horse>;
  /** Sire and dam from the horse's details, by horse id. */
  parents?: Record<string, { sire: string | null; dam: string | null; failed: boolean }>;
  care?: Part<CareRecord>;
  calendar?: Ranged<CalendarEntry>;
  /** By horse id. */
  vitals?: Record<string, Part<Reading>>;
  expenses?: Ranged<Expense>;
  rides?: Ranged<TrainingLog>;
  goals?: Part<Goal>;
  stock?: Part<Stock>;
  stockUse?: Ranged<UseRow>;
};

/** One finished answer. `asks` is the question it answers; the AI picks by that and never sees `text`. */
export type Card = { id: string; words: string[]; asks: string; text: string; href: string; about: string };

/** The database hands back at most this many rows at once (supabase/config.toml max_rows). */
export const ROW_LIMIT = 1000;
/** Stand-ins for "from the start" and "with no end". */
export const FIRST_DAY = "1900-01-01", LAST_DAY = "9999-12-31";

export const part = <T>(rows: T[], failed: boolean, limit: number = ROW_LIMIT): Part<T> =>
  ({ rows, failed, cut: rows.length >= Math.min(limit, ROW_LIMIT) });

/** Was this stretch of days read? */
export const covers = (read: { start: string; end: string }, start: string, end: string) => read.start <= start && read.end >= end;

export const nameOf = (h: Pick<Horse, "name" | "barnName">) => h.barnName?.trim() || h.name;
