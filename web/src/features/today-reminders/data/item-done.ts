import "server-only";
import { shortDate, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import type { Undo } from "../domain/action-result";
import { doneWords, type DoneAnswer } from "../domain/done-words";
import { refused, SIGN_IN, type Failed } from "./hg-error";

export type DoneOk = { ok: true; words: string; undo: Undo; nextOn: string | null; recordId: string | null };
export type DoneOptions = {
  note?: string | null; product?: string | null;
  /** The day it was really done. Left out: today. */
  doneOn?: string;
  /** Leave out for the usual next date, null for none, or the day to book. */
  nextOn?: string | null;
  /** Only these horses; the rest stay due. */
  horses?: string[]; recordKind?: string;
};

/** The one Done for every screen: writes the care record for each horse and books the next date, all in one database step. */
export async function completeItem(id: string, at: string | null, o: DoneOptions = {}): Promise<DoneOk | Failed> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.rpc("calendar_complete", {
    p_event: id, p_occurs_at: at, p_action: "done", p_note: o.note ?? null,
    p_details: {
      ...(o.product ? { product: o.product } : {}), ...(o.doneOn ? { done_on: o.doneOn } : {}), ...(o.nextOn !== undefined ? { next_on: o.nextOn ?? "" } : {}),
      ...(o.horses ? { horses: o.horses } : {}), ...(o.recordKind ? { record_kind: o.recordKind } : {}),
    },
  });
  if (error) return refused(error, "done");
  const a = data as DoneAnswer;
  const today = todayIn(await getTz());
  return { ok: true, words: doneWords(a, (d) => shortDate(d, today)), undo: { id, at: a.occurs_at ?? at }, nextOn: a.next_on ?? null, recordId: a.record_id ?? null };
}

/** Undo for Done and Skip: the date is open again, and what Done wrote goes away when nobody has touched it since. */
export async function reopenItem(u: Undo): Promise<{ ok: true } | Failed> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.rpc("calendar_complete", { p_event: u.id, p_occurs_at: u.at, p_action: "reopen" });
  return error ? refused(error, "undo") : { ok: true };
}

export async function skipItem(id: string, at: string | null): Promise<{ ok: true; undo: Undo } | Failed> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.rpc("calendar_complete", { p_event: id, p_occurs_at: at, p_action: "skip" });
  return error ? refused(error, "skip") : { ok: true, undo: { id, at: (data as DoneAnswer).occurs_at ?? at } };
}

export async function moveItem(id: string, at: string | null, to: string): Promise<{ ok: true } | Failed> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.rpc("calendar_complete", { p_event: id, p_occurs_at: at, p_action: "move", p_move_to: to });
  return error ? refused(error, "move") : { ok: true };
}

/** Clears every missed day of a repeating item before `before`. */
export async function clearMissed(id: string, before: string): Promise<{ ok: true; count: number } | Failed> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.rpc("calendar_catch_up", { p_event: id, p_before: before });
  return error ? refused(error, "clear missed") : { ok: true, count: Number(data) || 0 };
}
