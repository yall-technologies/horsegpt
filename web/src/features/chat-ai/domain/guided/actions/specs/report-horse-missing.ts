import type { Draft } from "../draft.ts";
import { horseName } from "../horse.ts";
import { textField } from "../read-bits.ts";
import type { Args } from "../types.ts";
import type { Spec } from "../spec.ts";
import { dayIn } from "../when.ts";

const SEEN_MOST = 160;
const SEEN = /\b(?:last seen|seen last)(?: (?:at|in|near|by|on)\b)? ?([^.;!?]*)/;

/** What follows "last seen", without the day words. */
function placeIn(draft: Draft): string {
  const match = new RegExp(SEEN.source, "d").exec(draft.low), at = match?.indices?.[1];
  if (!match || !at) return "";
  const [from, to] = at;
  // "this morning" stays with the place: the report has no field for the time of day.
  const days = draft.used.filter((s) => s.from >= from && s.to <= to && !/\b(?:morning|night|afternoon|evening|noon)\b/.test(draft.low.slice(s.from, s.to))).sort((a, b) => b.from - a.from);
  let place = draft.message.slice(from, to);
  for (const day of days) place = place.slice(0, day.from - from) + place.slice(day.to - from);
  draft.take({ from: match.index, to });
  return place.replace(/^[\s,]*(?:at|in|near|by|on)\s+/i, "").replace(/[\s,]*\b(?:at|in|near|by|on)?[\s,]*$/i, "").trim();
}

function fill(draft: Draft): Args {
  const horse = horseName(draft, true);
  const date = dayIn(draft, "past", { required: true, question: "What day was the horse last seen?" });
  const stolen = draft.claim(/\bstolen\b/) ? true : undefined;
  const place = placeIn(draft);
  const last_seen_at = textField(draft, "place", place || null, "Where was the horse last seen?", SEEN_MOST);
  draft.claimAll(/\b(?:got|is|been|went) (?:out|gone|loose)\b/);
  draft.claimAll(/\b(?:report|post|mark|flag|put|up|missing|as)\b/);
  return { horse, last_seen_at, date, stolen };
}

export const reportHorseMissing: Spec = {
  key: "report_horse_missing",
  asks: "Report one of my horses missing or stolen",
  words: ["missing", "stolen", "report"],
  gate: (low) => /\b(?:missing|stolen)\b/.test(low) && /\b(?:report|post|mark|flag|put (?:[a-z']+ )?up)\b/.test(low) && !/\b(?:shoe|halter|saddle|tack|blanket|papers?)\b/.test(low),
  notes: { key: "details", most: 1000 },
  fill,
};
