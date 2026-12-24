import "server-only";
import { db, loaded } from "@core/data/db";
import type { BoardRow, ClassRow, DrawRow, Live, LiveNow, UpdateRow } from "./events-types";

type Client = Awaited<ReturnType<typeof db>>["sb"];
type DrawnClass = Pick<ClassRow, "id" | "status" | "show_on_horsegpt">;
const DRAWN = ["drawn", "running", "results_in", "final"];
export const UPDATES_SHOWN = 12;
export const UPDATE_COLS = "id,class_id,kind,message,created_at";
const num = (v: unknown) => (v == null ? null : Number(v));

/** The order of go and the live results of every class that has been drawn, in the order the classes came. */
export async function drawnBoards(sb: Client, classes: DrawnClass[]): Promise<Live[]> {
  return Promise.all(classes.filter((c) => DRAWN.includes(c.status)).map(async (c) => {
    const [draw, board] = await Promise.all([
      sb.rpc("event_draw_list", { p_class: c.id }),
      c.show_on_horsegpt ? sb.rpc("live_class_board", { p_class: c.id }) : Promise.resolve({ data: null, error: null }),
    ]);
    return {
      classId: c.id, draw: draw.error ? [] : (draw.data ?? []) as DrawRow[],
      board: board.error || !board.data ? null : (board.data as BoardRow[]).map((b) => ({ ...b, time_seconds: num(b.time_seconds), gap_seconds: num(b.gap_seconds), time_to_beat: num(b.time_to_beat) })),
    };
  }));
}

/** Only what changes while a show runs: the arena, the office's updates and the boards. Null when it can't be read. */
export async function liveNow(eventId: string): Promise<LiveNow | null> {
  const { sb } = await db();
  const [event, updates, classes] = await Promise.all([
    sb.from("events").select("arena_status,arena_note,arena_status_at").eq("id", eventId).maybeSingle(),
    sb.from("event_updates").select(UPDATE_COLS).eq("event_id", eventId).order("created_at", { ascending: false }).limit(UPDATES_SHOWN),
    sb.from("classes").select("id,status,show_on_horsegpt").eq("event_id", eventId).is("revoked_at", null).order("sort").order("name").limit(300),
  ]);
  if (event.error || updates.error || classes.error || !event.data) {
    loaded([], event.error ?? updates.error ?? classes.error, "liveNow"); // writes the reason to the log
    return null;
  }
  return { ...(event.data as Pick<LiveNow, "arena_status" | "arena_note" | "arena_status_at">), updates: updates.data as UpdateRow[], live: await drawnBoards(sb, classes.data as DrawnClass[]) };
}
