import "server-only";
import { isMissing } from "@core/data/safe";
import type { ActionResult } from "@/components/community/action-form";

// What the database says, in plain words. Shared by every action of this app.
const SAID: [RegExp, string][] = [
  [/HG_LOCKED/, "Picks are closed for this race."],
  [/HG_BET_LINK/, "Betting sites aren't allowed here. Take that out and save again."],
  [/HG_BEST_USED/, "Your best pick for that day already ran. You get one a day."],
  [/HG_BEST_WIN/, "Your best pick needs a winner. Pick one under Win first."],
  [/HG_PICK_SCRATCHED/, "That horse is scratched. Pick another one."],
  [/every pick must be/, "Pick horses from this race."],
  [/HG_HAS_PICKS/, "Other members have already picked in this race, so that can't change. You can mark a horse scratched instead."],
  [/HG_SHOW_RACE/, "The show runs this one. Its own entries and results come in by themselves."],
  [/HG_NOT_RUN/, "Wait until the race has run and its results are in."],
  [/HG_NO_FINISH|enter at least the winner/, "Enter at least the winner (1)."],
  [/HG_OWN_RESULTS/, "Another member has to confirm these."],
  [/HG_FEW_ENTRIES/, "This class needs at least two horses entered first."],
  [/HG_TEAM_CLASS/, "Team classes don't have picks yet."],
  [/HG_NO_CLASS/, "That class isn't here any more."],
  [/HG_RATE_LIMIT/, "That's as many as one member can add today. Try again tomorrow."],
  [/HG_TOO_MANY/, "You run as many of these as one member can. End one first."],
  [/HG_ADULTS_ONLY/, "An adult starts these. Ask a parent, coach or trainer to start it and add you."],
  [/HG_NOT_YOURS|HG_RACE_FIXED|row-level security|only the member/, "That isn't yours to change."],
  [/HG_OFF/, "This is switched off right now."],
  [/race_cards_unique_idx/, "That race is already on HorseGPT. Open it from the list instead."],
  [/race_entries_card_id_program_no_key|duplicate key/, "That program number is already used in this race."],
  [/stream_url|replay_url/, "A video link has to start with https:// and have no spaces."],
];
export const SIGN_IN: ActionResult = { ok: false, message: "Sign in first." };
export const RACE_NOT_LOADED: ActionResult = { ok: false, message: "This race didn't load. Try again." };
export const GONE: ActionResult = { ok: false, message: "That race isn't there any more." };

export function sorry(what: string, e: { code?: string; message: string }): { ok: false; message: string } {
  const hit = SAID.find(([re]) => re.test(e.message));
  if (hit) return { ok: false, message: hit[1] };
  console.error("racing", what, e.message);
  return { ok: false, message: isMissing(e) ? "Race picks aren't switched on yet. Nothing was lost: try again later." : "That didn't save. Check your signal and try again." };
}
const WORD_MAX = 300;
export const text = (f: FormData, k: string, max = WORD_MAX) => String(f.get(k) ?? "").trim().slice(0, max);
export const idIn = (f: FormData, k: string) => { const s = text(f, k); return /^[0-9a-f-]{36}$/i.test(s) ? s : null; };
