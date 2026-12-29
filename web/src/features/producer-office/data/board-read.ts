import "server-only";
import { db } from "@core/data/db";
import { isUuid } from "../domain/form";
import type { BoardRow, Cutoff } from "../domain/board-groups";
import { readRows } from "./call";

type Extras = { cutoffs: Cutoff[]; scores: [number, number | string][] };
type BoardClass = { id: string; name: string; status: string; events: { id: string; name: string; status: string } | null };

/** The class on the big screen, or null when it isn't this member's to see. */
export async function boardClass(id: string): Promise<{ k: BoardClass | null; failed: boolean }> {
  if (!isUuid(id)) return { k: null, failed: false };
  const { sb } = await db();
  const { data, error } = await sb.from("classes").select("id,name,status,events(id,name,status)").eq("id", id).maybeSingle();
  return { k: data as unknown as BoardClass | null, failed: Boolean(error) };
}

const num = (v: unknown) => (v == null ? null : Number(v));

export async function boardData(classId: string) {
  const { sb } = await db();
  const [rows, extra] = await Promise.all([readRows<BoardRow>("live_class_board", { p_class: classId }), sb.rpc("board_extras", { p_class: classId })]);
  const x = extra.data as Extras | null;
  return {
    failed: rows.failed || Boolean(extra.error),
    rows: rows.rows.map((r) => ({ ...r, time_seconds: num(r.time_seconds), time_to_beat: num(r.time_to_beat) })),
    cutoffs: (x?.cutoffs ?? []).map((c) => ({ ...c, starts_at_seconds: Number(c.starts_at_seconds) })),
    scores: new Map((x?.scores ?? []).map(([draw, score]) => [Number(draw), Number(score)])),
  };
}
