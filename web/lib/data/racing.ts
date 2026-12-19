import "server-only";
import { db } from "@core/data/db";
import { loadRows, isMissing, type Loaded } from "@core/data/safe";
import { leaderboard, type BoardLine, type Finish } from "@/lib/race-picks";

// Race picks and handicapping. Tables (horsegpt, migration 20261216340000): race_cards, race_entries, race_picks;
// functions race_card_picks(card), race_leaderboard_rows(days), race_card_results(card, finish), race_entry_form(card).
// HorseGPT doesn't take bets: this is picks and points only.

export type RaceCard = {
  id: string; track: string; race_date: string; race_no: number; distance: string | null; surface: string;
  race_type: string | null; status: "open" | "closed" | "official"; created_by: string;
};
export type RaceEntry = {
  id: string; card_id: string; program_no: string; horse_name: string; jockey: string | null; trainer: string | null;
  morning_line: string | null; animal_id: string | null; scratched: boolean; finish_pos: number | null;
};
export type PickRow = {
  id: string; user_id: string; who: string | null; is_me: boolean; win_entry: string | null; place_entry: string | null;
  show_entry: string | null; exacta_first: string | null; exacta_second: string | null; note: string | null; updated_at: string;
};
export type FormLine = { entry_id: string; event_name: string; event_date: string | null; class_name: string | null; place: number | null; time_text: string | null; money_cents: number | null };
export type Saved = { ok: true; id: string } | { ok: false; error: string };

const CARD_COLS = "id,track,race_date,race_no,distance,surface,race_type,status,created_by";
const ENTRY_COLS = "id,card_id,program_no,horse_name,jockey,trainer,morning_line,animal_id,scratched,finish_pos";
const NOT_ON = "Race picks aren't switched on yet. Nothing was lost: try again later.";
const FAILED = "That didn't save. Check your signal and try again.";

function writeError(e: { code?: string; message?: string } | null, where: string): { ok: false; error: string } {
  console.error(`[racing] ${where}:`, e?.message ?? e);
  if (isMissing(e)) return { ok: false, error: NOT_ON };
  const m = e?.message ?? "";
  if (/race_cards_unique_idx/.test(m)) return { ok: false, error: "That race is already on HorseGPT. Open it from the list instead." };
  if (/race_entries_card_id_program_no_key|duplicate key/.test(m)) return { ok: false, error: "That program number is already used in this race." };
  if (/every pick must be/.test(m)) return { ok: false, error: "Pick horses from this race." };
  if (/row-level security|only the member/.test(m)) return { ok: false, error: "This race is closed, or it isn't yours to change." };
  if (/enter at least the winner/.test(m)) return { ok: false, error: "Enter at least the winner." };
  return { ok: false, error: FAILED };
}

export async function listCards(opts: { from?: string; limit?: number } = {}): Promise<Loaded<RaceCard>> {
  const { sb } = await db();
  let q = sb.from("race_cards").select(CARD_COLS);
  if (opts.from) q = q.gte("race_date", opts.from);
  return loadRows<RaceCard>(q.order("race_date", { ascending: false }).order("track").order("race_no").limit(opts.limit ?? 200));
}

export type CardView = { card: RaceCard; entries: RaceEntry[]; picks: PickRow[]; form: FormLine[]; mine: PickRow | null; canEdit: boolean };

export async function getCard(id: string, isAdmin: boolean): Promise<{ state: "ok" | "missing" | "error" | "none"; view: CardView | null }> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { state: "none", view: null };
  const { sb, userId } = await db();
  const card = await loadRows<RaceCard>(sb.from("race_cards").select(CARD_COLS).eq("id", id).limit(1));
  if (card.state !== "ok") return { state: card.state, view: null };
  if (!card.rows[0]) return { state: "none", view: null };
  const [entries, picks, form] = await Promise.all([
    loadRows<RaceEntry>(sb.from("race_entries").select(ENTRY_COLS).eq("card_id", id).order("program_no").limit(60)),
    loadRows<PickRow>(sb.rpc("race_card_picks", { p_card: id })),
    loadRows<FormLine>(sb.rpc("race_entry_form", { p_card: id })),
  ]);
  if (entries.state === "error" || picks.state === "error") return { state: "error", view: null };
  const sorted = [...entries.rows].sort((a, b) => parseInt(a.program_no) - parseInt(b.program_no) || a.program_no.localeCompare(b.program_no));
  const c = card.rows[0];
  return {
    state: "ok",
    view: { card: c, entries: sorted, picks: picks.rows, form: form.rows, mine: picks.rows.find((p) => p.is_me) ?? null,
      canEdit: c.created_by === userId || isAdmin },
  };
}

type LbRow = { card_id: string; user_id: string; who: string | null; is_me: boolean; win_entry: string | null; place_entry: string | null;
  show_entry: string | null; exacta_first: string | null; exacta_second: string | null; finish: Finish | null };

export async function getLeaderboard(days = 90): Promise<{ state: "ok" | "missing" | "error"; lines: BoardLine[] }> {
  const { sb } = await db();
  const r = await loadRows<LbRow>(sb.rpc("race_leaderboard_rows", { p_days: days }));
  return {
    state: r.state,
    lines: leaderboard(r.rows.map((x) => ({
      userId: x.user_id, who: x.who ?? "Member", isMe: x.is_me, cardId: x.card_id, finish: x.finish ?? {},
      pick: { win: x.win_entry, place: x.place_entry, show: x.show_entry, exactaFirst: x.exacta_first, exactaSecond: x.exacta_second },
    }))),
  };
}

export type NewCard = { track: string; raceDate: string; raceNo: number; distance: string | null; surface: string; raceType: string | null };
export type NewEntry = { programNo: string; horseName: string; jockey: string | null; trainer: string | null; morningLine: string | null };

export async function addCard(c: NewCard, entries: NewEntry[]): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("race_cards").insert({
    track: c.track, race_date: c.raceDate, race_no: c.raceNo, distance: c.distance, surface: c.surface, race_type: c.raceType, created_by: userId,
  }).select("id").single();
  if (error || !data) return writeError(error, "addCard");
  const id = (data as { id: string }).id;
  if (entries.length) {
    const r = await sb.from("race_entries").insert(entries.map((e) => ({
      card_id: id, program_no: e.programNo, horse_name: e.horseName, jockey: e.jockey, trainer: e.trainer, morning_line: e.morningLine,
    })));
    if (r.error) {
      await sb.from("race_cards").delete().eq("id", id);
      return writeError(r.error, "addCard entries");
    }
  }
  return { ok: true, id };
}

export async function addEntry(cardId: string, e: NewEntry): Promise<Saved> {
  const { sb } = await db();
  const { data, error } = await sb.from("race_entries").insert({
    card_id: cardId, program_no: e.programNo, horse_name: e.horseName, jockey: e.jockey, trainer: e.trainer, morning_line: e.morningLine,
  }).select("id").single();
  if (error || !data) return writeError(error, "addEntry");
  return { ok: true, id: (data as { id: string }).id };
}

export async function setScratched(entryId: string, scratched: boolean): Promise<Saved> {
  const { sb } = await db();
  const { data, error } = await sb.from("race_entries").update({ scratched }).eq("id", entryId).select("id");
  if (error) return writeError(error, "setScratched");
  if (!data?.length) return { ok: false, error: "This race isn't yours to change." };
  return { ok: true, id: entryId };
}

export async function deleteEntry(entryId: string): Promise<Saved> {
  const { sb } = await db();
  const { error } = await sb.from("race_entries").delete().eq("id", entryId);
  if (error) return writeError(error, "deleteEntry");
  return { ok: true, id: entryId };
}

export async function deleteCard(cardId: string): Promise<Saved> {
  const { sb } = await db();
  const { error } = await sb.from("race_cards").delete().eq("id", cardId);
  if (error) return writeError(error, "deleteCard");
  return { ok: true, id: cardId };
}

export type PickIn = { win: string | null; place: string | null; show: string | null; exactaFirst: string | null; exactaSecond: string | null; note: string | null };

export async function savePick(cardId: string, p: PickIn): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("race_picks").upsert({
    card_id: cardId, user_id: userId, win_entry: p.win, place_entry: p.place, show_entry: p.show,
    exacta_first: p.exactaFirst, exacta_second: p.exactaSecond, note: p.note,
  }, { onConflict: "card_id,user_id" }).select("id").single();
  if (error || !data) return writeError(error, "savePick");
  return { ok: true, id: (data as { id: string }).id };
}

export async function deletePick(cardId: string): Promise<Saved> {
  const { sb, userId } = await db();
  const { error } = await sb.from("race_picks").delete().eq("card_id", cardId).eq("user_id", userId ?? "");
  if (error) return writeError(error, "deletePick");
  return { ok: true, id: cardId };
}

export async function enterResults(cardId: string, finish: Record<string, number>): Promise<Saved> {
  const { sb } = await db();
  const { error } = await sb.rpc("race_card_results", { p_card: cardId, p_finish: finish });
  if (error) return writeError(error, "enterResults");
  return { ok: true, id: cardId };
}
