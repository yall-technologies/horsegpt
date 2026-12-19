import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";

// Reads for the come-back pieces: streaks of the chats on screen, the Notes row, today's birthday nudges, my private
// note on a person, my birthday and hide-streaks choice, and my year recap (counts only). Each hides when Admin turns
// its piece off (the database returns nothing).
export type Streak = { count: number; best: number; alive: boolean; restorable: boolean };
export type Note = { userId: string; memberNo: number | null; name: string; body: string; audience: string; mine: boolean };
export type Nudge = { kind: "member" | "horse"; id: string; name: string; memberNo: number | null; years: number | null };
export type Recap = { year: number; messages_sent: number; voice_minutes: number; call_minutes: number; chats: number;
  top_chats: { thread_id: string; count: number; name: string | null }[]; top_reactions: { emoji: string; count: number }[];
  top_horses: { animal_id: string; count: number; name: string | null }[] };

export async function comeBackReads(what: { streaks?: string[]; notes?: boolean; nudges?: boolean; contact?: string; mine?: boolean; recap?: number }) {
  const sb = await supabaseServer();
  const [s, n, b, c, bd, hid, r] = await Promise.all([
    what.streaks?.length ? loadRows<{ thread_id: string; count: number; best: number; alive: boolean; restorable: boolean }>(sb.rpc("dm_streaks_for", { p_ids: what.streaks })) : null,
    what.notes ? loadRows<{ user_id: string; member_no: number | null; name: string; body: string; audience: string; mine: boolean }>(sb.rpc("notes_row")) : null,
    what.nudges ? loadRows<{ kind: "member" | "horse"; id: string; name: string; member_no: number | null; years: number | null }>(sb.rpc("birthday_nudges")) : null,
    what.contact ? sb.rpc("contact_note_get", { p_user: what.contact }) : null,
    what.mine ? loadRows<{ month: number; day: number; share: boolean }>(sb.rpc("birthday_mine")) : null,
    what.mine ? sb.rpc("dm_streaks_hidden") : null,
    what.recap ? sb.rpc("dm_recap_get", { p_year: what.recap }) : null,
  ]);
  return {
    streaks: new Map((s?.rows ?? []).map((x) => [x.thread_id, { count: x.count, best: x.best, alive: x.alive, restorable: x.restorable } satisfies Streak])),
    notes: (n?.rows ?? []).map((x): Note => ({ userId: x.user_id, memberNo: x.member_no, name: x.name, body: x.body, audience: x.audience, mine: x.mine })),
    nudges: (b?.rows ?? []).map((x): Nudge => ({ kind: x.kind, id: x.id, name: x.name, memberNo: x.member_no, years: x.years })),
    contactNote: typeof c?.data === "string" ? c.data : null,
    birthday: bd?.rows[0] ?? null,
    streaksHidden: Boolean(hid?.data),
    recap: (r?.data ?? null) as Recap | null,
  };
}
