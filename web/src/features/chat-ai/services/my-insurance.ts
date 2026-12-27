import "server-only";
import { liveNumbers, liveText } from "@core/policy/live";
import { readLiveFlag } from "@core/policy/live-flag";
import { choicesIn, nameOf } from "@features/insurance";
import { myPolicies } from "./my-policies";

const DOLLAR = 100;
const MOST = 40;
const inDollars = (cents: number | null) => (cents === null ? null : cents / DOLLAR);

/** The member's own policies and running clocks, to read out. No policy number: the member opens the page for that. */
export async function myInsurance() {
  if (!(await readLiveFlag("app_insurance"))) return { error: "StableCover is switched off right now." };
  const [policies, kinds, covers, usual, note] = await Promise.all([myPolicies(), liveText("insurance_kinds"), liveText("insurance_covers"), liveNumbers(["insurance_notice_hours"] as const), liveText("insurance_advice_note")]);
  if (!policies) return { error: "The policies could not be read right now." };
  const kindNames = choicesIn(kinds), coverNames = choicesIn(covers);
  return {
    policies: policies.slice(0, MOST).map((p) => ({
      company: p.company, kind: nameOf(kindNames, p.kind_key ?? p.kind), horse: p.horse, starts: p.starts_on, ends: p.ends_on, claim_phone: p.claim_phone, covers_up_to: inDollars(p.covers_cents), deductible: inDollars(p.deductible_cents),
      hours_to_tell_them: p.notice_hours ?? usual.insurance_notice_hours, extra_cover: p.covers.map((c) => ({ name: nameOf(coverNames, c.cover_key), limit: inDollars(c.limit_cents) })),
      open_claims: p.claims.filter((c) => c.status === "open").map((c) => ({ day: c.happened_on, what: c.what })),
      running_clocks: p.clocks.filter((c) => !c.told_at && !c.closed_at).map((c) => ({ what: c.what, tell_them_by: c.due_at })), open: `/insurance/${p.id}`,
    })),
    say: `Never say something is or isn't covered. ${note}`,
  };
}
