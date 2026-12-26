import { pct } from "../../../../lib/breeding/inbreeding.ts";
import { methodLabel, usd } from "../../../../lib/incentives.ts";

export type PedigreeKnown = "registry" | "names" | "none";
export type MatchFacts = {
  coi: number | null; hisPedigree: PedigreeKnown; herPedigree: PedigreeKnown; coiLimitPct: number;
  herPrograms: string[]; hisPrograms: string[];
  feeCents: number | null; maxFeeCents: number | null;
  methodWanted: string | null; methods: string[] | null;
  stateWanted: string | null; state: string | null;
  liveFoal: boolean;
  /** Foals with published results under his name; null when the lookup didn't run. */
  progeny: { ran: number; earners: number; earned: number } | null;
};
export type Tone = "good" | "watch" | "unknown";
export type Reason = { tone: Tone; words: string };
export type Score = { points: number; reasons: Reason[] };

const PTS = { clean: 2, underLimit: 1, overLimit: -3, program: 2, mostPrograms: 3, fee: 1, overFee: -2, method: 1, noMethod: -2, state: 1, liveFoal: 1, ran: 1, earned: 1 } as const;

/** The programs both list, matched without minding capitals. */
export function sharedPrograms(hers: string[], his: string[]): string[] {
  const mine = new Set(hers.map((p) => p.trim().toLowerCase()));
  return [...new Map(his.filter((p) => mine.has(p.trim().toLowerCase())).map((p) => [p.trim().toLowerCase(), p.trim()])).values()];
}

function inbreeding(f: MatchFacts): Score {
  const reasons: Reason[] = [];
  let points = 0;
  const partial = f.hisPedigree !== "registry" || f.herPedigree !== "registry";
  if (f.coi != null && f.coi > 0) {
    const over = f.coi * 100 > f.coiLimitPct;
    points = over ? PTS.overLimit : partial ? 0 : PTS.underLimit;
    const words = `Foal's inbreeding ${partial ? "at least " : ""}${pct(f.coi)}`;
    reasons.push({ tone: over ? "watch" : partial ? "unknown" : "good", words: over ? `${words}, above ${f.coiLimitPct}%` : partial ? `${words}, from what is on file` : `${words}, within ${f.coiLimitPct}%` });
  } else if (!partial && f.coi != null) {
    points = PTS.clean;
    reasons.push({ tone: "good", words: "No horse on both sides in the 5 generations on file" });
  }
  for (const [known, who] of [[f.hisPedigree, "his"], [f.herPedigree, "her"]] as const) {
    if (known === "none") reasons.push({ tone: "unknown", words: `Not known: ${who} pedigree isn't on file` });
    else if (known === "names" && !(f.coi != null && f.coi > 0)) reasons.push({ tone: "unknown", words: `Not known: only the parents' names are on file for ${who === "his" ? "him" : "her"}` });
  }
  return { points, reasons };
}

/** How well he suits her, with every reason in words. What isn't known never counts for or against. */
export function scoreMatch(f: MatchFacts): Score {
  const base = inbreeding(f);
  let points = base.points;
  const reasons = [...base.reasons];
  const add = (tone: Tone, words: string, n = 0) => { reasons.push({ tone, words }); points += n; };

  const both = sharedPrograms(f.herPrograms, f.hisPrograms);
  if (both.length) add("good", `Both list ${both.join(", ")}, so the foal may qualify`, Math.min(both.length, PTS.mostPrograms) * PTS.program);
  else if (!f.herPrograms.length) add("unknown", "No incentive programs saved for her to compare");
  else if (!f.hisPrograms.length) add("unknown", "No incentive programs listed for him");

  if (f.feeCents == null) add("unknown", "Fee not listed");
  else if (f.maxFeeCents != null) {
    const over = f.feeCents > f.maxFeeCents;
    add(over ? "watch" : "good", `Fee ${usd(f.feeCents / 100)}, ${over ? "over" : "within"} your ${usd(f.maxFeeCents / 100)}`, over ? PTS.overFee : PTS.fee);
  }

  if (f.methodWanted) {
    const word = methodLabel(f.methodWanted);
    if (!f.methods?.length) add("unknown", "Breeding methods not listed");
    else if (f.methods.includes(f.methodWanted)) add("good", `Offers ${word.toLowerCase()}`, PTS.method);
    else add("watch", `Does not list ${word.toLowerCase()}`, PTS.noMethod);
  }
  if (f.stateWanted) {
    if (!f.state) add("unknown", "State not listed");
    else if (f.state === f.stateWanted) add("good", `Stands in ${f.state}`, PTS.state);
    else add("watch", `Stands in ${f.state}, not ${f.stateWanted}`);
  }
  if (f.liveFoal) add("good", "Live foal guarantee", PTS.liveFoal);
  else add("unknown", "No live foal guarantee listed");

  const p = f.progeny;
  if (p && p.ran > 0) {
    const ran = p.ran === 1 ? "1 foal has" : `${p.ran} foals have`;
    const earned = p.earners ? `${p.earners} earned ${usd(p.earned)}` : "no money recorded";
    add("good", `Published results we hold: ${ran} run, ${earned}`, PTS.ran + (p.earners ? PTS.earned : 0));
  } else add("unknown", p ? "No published results for his foals in what we hold" : "His foals' published results couldn't be read");
  return { points, reasons };
}
