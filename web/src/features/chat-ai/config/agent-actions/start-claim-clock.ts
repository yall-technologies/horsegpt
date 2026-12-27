import "server-only";
import { z } from "zod";
import { db } from "@core/data/db";
import { readLiveFlag } from "@core/policy/live-flag";
import { myPolicies, type MyPolicy } from "../../services/my-policies";
import { str, opt, horseFor, isErr } from "./kit";
import { define } from "./types";

const BARE_120 = 120;
const BARE_200 = 200;
const FAILED = "The clock didn't start. Open StableCover and start it there.";
const label = (p: MyPolicy) => [p.company ?? p.kind_key ?? p.kind, p.horse].filter(Boolean).join(", ");
// The database says why in words after its own code.
const words = (message: string) => /HG_[A-Z_]+: (.+)$/m.exec(message)?.[1] ?? FAILED;

export const startClaimClockAction = define({
  key: "start_claim_clock", label: "Start a claim clock", area: "money", risk: "auto", reach: "private", startsOff: true,
  describe: "Start the clock to tell an insurance company about something that happened to an insured horse or thing. It only reminds the member. It never contacts the insurer, so always tell the member to call them.",
  input: z.object({ what: str(BARE_200).describe("What happened, in the member's words"), horse: opt(BARE_120), company: opt(BARE_120).describe("The insurance company, when the member named one") }),
  preview: async (a) => `Start the clock to tell your insurer: ${a.what}`,
  run: async (a, ctx) => {
    if (!(await readLiveFlag("app_insurance"))) return { ok: false, error: "StableCover is switched off right now." };
    const h = await horseFor(a.horse);
    if (isErr(h)) return { ok: false, error: h.error };
    const all = await myPolicies();
    if (!all) return { ok: false, error: "Your policies could not be read right now. Try again in a minute." };
    const want = a.company?.toLowerCase();
    const fits = all.filter((p) => (p.ends_on === null || p.ends_on >= ctx.today) && (!h || p.horse_uuid === h.id) && (!want || p.company?.toLowerCase().includes(want)));
    const [policy] = fits;
    if (!policy) return { ok: false, error: "None of your running policies fits that. Add it in StableCover first." };
    if (fits.length > 1) return { ok: false, error: `More than one policy fits: ${fits.map(label).join("; ")}. Say which one.` };
    const { sb } = await db();
    const { data, error } = await sb.rpc("cover_clock_start", { p_policy: policy.id, p_what: a.what });
    if (error) return { ok: false, error: words(error.message) };
    return { ok: true, summary: `Started the clock to tell ${policy.company ?? "your insurer"}: ${a.what}. Call them${policy.claim_phone ? ` at ${policy.claim_phone}` : ""}`, result: { table: "stablecover_clocks", id: data }, link: `/insurance/${policy.id}` };
  },
  undo: async (r) => {
    const { sb } = await db();
    const { error } = await sb.rpc("cover_clock_close", { p_id: String(r.id) });
    return error ? { ok: false, error: words(error.message) } : { ok: true };
  },
});
