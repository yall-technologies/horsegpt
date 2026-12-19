import "server-only";
import { call } from "./call";

// The come-back pieces (BarnLine BL-33): restore a streak, hide streaks for me, share or clear my note, a private
// note on a person, my birthday (month and day, shared or not) and building my year recap. The database checks each.
type In = { thread?: string; on?: boolean; body?: string; audience?: string | null; user?: string; month?: number | null; day?: number; year?: number };
type Tool = "restore" | "hide_streaks" | "note_set" | "note_clear" | "contact_note" | "birthday" | "recap_build";

export function comeBackTool(tool: Tool, i: In) {
  switch (tool) {
    case "restore": return call<number>("dm_streak_restore", { p_thread: i.thread });
    case "hide_streaks": return call<null>("dm_streaks_hide_set", { p_hide: Boolean(i.on) });
    case "note_set": return call<null>("dm_note_set", { p_body: i.body, p_audience: i.audience ?? null });
    case "note_clear": return call<null>("note_clear", {});
    case "contact_note": return call<null>("contact_note_set", { p_user: i.user, p_body: i.body ?? "" });
    case "birthday": return call<null>("birthday_set", { p_month: i.month ?? null, p_day: i.day ?? null, p_share: Boolean(i.on) });
    default: return call<null>("dm_recap_build", { p_year: i.year });
  }
}
