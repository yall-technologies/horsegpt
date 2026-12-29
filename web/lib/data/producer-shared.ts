import { isMissing } from "@core/data/safe";
export type Res<T> = { ok: true; data: T } | { ok: false; error: string };
export type PgError = { code?: string; message?: string; details?: string } | null;

export const ok = <T>(data: T): Res<T> => ({ ok: true, data });

/** Turns database refusals into plain words. */
export function why(e: PgError, what = "That"): string {
  const m = `${e?.message ?? ""} ${e?.details ?? ""}`;
  if (isMissing(e)) return `${what} isn't switched on yet. Nothing was lost.`;
  if (/HG_NOT_PRODUCER/.test(m)) return "Your producer application has to be approved before you can publish events.";
  if (/HG_RATE_LIMIT/.test(m)) return "That's the limit for today. Try again tomorrow.";
  if (/HG_NOT_ALLOWED|42501|row-level security|permission denied/i.test(m) || e?.code === "42501") return "Only this event's owner or office staff can do that.";
  if (/HG_SCORER_WINS/.test(m)) return "The official scorer already saved this run. Ask them to change it.";
  if (/HG_BAD_CLASS/.test(m)) return "That class isn't part of this event.";
  if (/HG_MAX_HORSES/.test(m)) return m.replace(/.*HG_MAX_HORSES:\s*/, "Limit reached: ").trim();
  if (/events_dates/.test(m)) return "The last day can't be before the first day.";
  if (/events_entry_window/.test(m)) return "Entries can't close before they open.";
  if (/payment_link|website/.test(m) && /check/.test(m)) return "Links must start with https://";
  if (/state/.test(m) && /check/.test(m)) return "Use the two-letter state, like TX.";
  if (/duplicate key|23505/.test(m) || e?.code === "23505") return "That's already there.";
  if (e?.code === "23514" || /violates check/.test(m)) return "One of the values isn't allowed. Check the numbers and lengths.";
  return `${what} didn't save. Check your signal and try again.`;
}

export const fail = <T>(e: PgError, what?: string): Res<T> => ({ ok: false, error: why(e, what) });
export type Klass = {
  id: string; event_id: string; name: string; discipline: string | null; kind: string; division_count: number; d_split: number;
  entry_fee_cents: number; office_fee_cents: number; added_money_cents: number; payback_pct: number | null; places_paid: number | null;
  sort: number; starts_at: string | null; status: string; show_on_horsegpt: boolean; max_horses_per_rider: number | null;
  entry_limit: number | null; min_age: number | null; max_age: number | null; needs_membership: string | null; team_event: boolean;
  registered_only: boolean; registry: string | null; min_horse_age: number | null; max_horse_age: number | null;
  payout_by: "hand" | "rule"; payout_rule_id: string | null; gaps: number[] | null; added_split: "ratio" | "even" | null; unfilled: "even" | "places" | "keep" | null;
  rides_on: string | null; rides_as: "next_go" | "short_go" | "average" | "sidepot" | "carryover" | null; parent_share_pct: number; round_no: number; needs_rework: boolean;
  draw_gap: number | null; pace_seconds: number | null; drag_every: number | null; drag_minutes: number | null; score_rule: "sum" | "average" | "drop_high_low"; judges: number;
};
