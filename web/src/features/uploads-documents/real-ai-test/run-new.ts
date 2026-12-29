import "server-only";
import { cogginsExpiry } from "../../../../lib/vaccines";
import { gateCoggins } from "../domain/coggins-scan";
import more from "./papers-any.json";
import { coggins } from "./reader/papers/coggins";
import { receipt } from "./reader/papers/receipt";
import { registration } from "./reader/papers/registration";
import { readPaper, valueIn } from "./reader/read-paper";
import type { Paper } from "./reader/shape";
import { ON_DAY, papers as cogginsPapers } from "./run";

export const kinds: Record<string, Paper> = { coggins, registration, receipt };
/** What the paper says. `fields`: "" is an open or empty value, null means nothing of the kind is printed. `isNot`: it is another kind of paper. */
export type Any = { id: string; paper: string; isPdf: boolean; isNot?: boolean; fields?: Record<string, string | null>; good?: boolean; data: string };
const old: Any[] = cogginsPapers.map((p) => ({
  id: p.id, paper: "coggins", isPdf: p.isPdf, data: p.data, ...(p.want.notCoggins ? { isNot: true } : {}), good: p.want.good ?? false,
  fields: p.want.unreadable ? { test_date: null, good_until: null, result: "negative" } : { test_date: p.want.testDate ?? "", good_until: p.want.expiresOn ?? null, result: p.want.result ?? "" },
}));
/** The first 21, then the ones held back until the reader was finished. */
export const all: Any[] = [...old, ...(more as Any[])];

const tidy = (v: string | null | undefined) => v?.toLowerCase().replace(/[^a-z0-9.-]/g, "") ?? null;
/** RIGHT: every field proven and right. NOT ON PAPER: it says plainly which one isn't printed, and that is so; never a pass. WORKING: not proven, so nobody is told a guess. WRONG: anything it calls proven, good or missing that isn't so. */
export async function runNew(at: number) {
  const p = all[at];
  if (!p) return null;
  const kind = kinds[p.paper]!, r = await readPaper(kind, new Uint8Array(Buffer.from(p.data, "base64")), p.isPdf), want = p.fields ?? {};
  const got = Object.fromEntries(kind.fields.map((f) => [f.key, r.fields[f.key]?.how === "not printed" ? null : r.notOnPaper.includes(f.key) ? null : valueIn(r.fields, f.key)]));
  const said = kind.fields.map((f) => f.key).filter((k) => r.fields[k] || r.notOnPaper.includes(k)), bad = p.isNot ? [] : said.filter((k) => tidy(got[k]) !== tidy(want[k]));
  const end = got.good_until ?? (got.test_date ? cogginsExpiry(got.test_date) : null);
  const good = p.paper === "coggins" && r.state === "proven" && r.kind === true && gateCoggins({ testedOn: got.test_date ?? null, expiresOn: end, result: got.result || null }, ON_DAY).good;
  const wrong = bad.length > 0 || (r.kind !== undefined && r.kind !== !p.isNot) || (good && !p.good), gone = kind.fields.filter((f) => !f.optional && want[f.key] === null).map((f) => f.key);
  const right = r.state === "proven" && (p.isNot ? r.kind === false : r.kind === true && good === (p.good ?? false));
  const mark = wrong ? "WRONG" : right ? "RIGHT" : r.state === "not on the paper" && r.notOnPaper.join() === gone.join() ? "NOT ON PAPER" : "WORKING";
  return { ...r, paper: p.id, type: p.paper, want: p.isNot ? "another kind of paper" : want, mark, bad, got, good, helped: Object.fromEntries(Object.entries(r.fields).map(([k, f]) => [k, f.how])) };
}
