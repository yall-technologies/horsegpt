import "server-only";
import { cogginsExpiry } from "../../../../lib/vaccines";
import { cleanResult, gateCoggins } from "../domain/coggins-scan";
import { atItsWord, readUntilProven } from "./proof/read-until-proven";
import { ON_DAY, papers, type Want } from "./run";

/** RIGHT: every field proven and right, with no help. WORKING: not proven yet, so it isn't good and nobody is told a guess. WRONG: called proven, but not what the paper says. */
export async function runNew(at: number) {
  const p = papers[at];
  if (!p) return null;
  const r = await readUntilProven(new Uint8Array(Buffer.from(p.data, "base64")), p.isPdf, ON_DAY), w = p.want as Want;
  const same = (x: { isCoggins: boolean | null; testDate: string | null; end: string | null; means: string; good: boolean }) =>
    w.unreadable ? false : w.notCoggins ? x.isCoggins === false : x.isCoggins === true && x.means === w.result && x.testDate === w.testDate && (!w.expiresOn || x.end === w.expiresOn) && x.good === w.good;
  const right = r.done && same({ isCoggins: r.proven.kind ?? null, testDate: r.proven.testDate ?? null, end: r.proven.end, means: r.proven.result?.means ?? "", good: r.good });
  // The first look alone, scored as the current instructions are: no proof asked, no second look.
  const f = atItsWord(r.looks[0]?.seen ?? null), means = cleanResult(f.words), end = f.end ?? (f.testDate ? cogginsExpiry(f.testDate) : null);
  const good = f.isCoggins === true && gateCoggins({ testedOn: f.testDate, expiresOn: end, result: means || null }, ON_DAY).good, first = same({ ...f, end, means, good });
  const firstWrong = !first && Boolean(w.unreadable || w.notCoggins ? good : (good && !w.good) || (f.testDate && f.testDate !== w.testDate) || (means && means !== w.result) || (w.result === "positive" && f.isCoggins && means !== "positive"));
  return { paper: p.id, want: w, mark: right ? "RIGHT" : r.done ? "WRONG" : "WORKING", firstLook: first ? "RIGHT" : firstWrong ? "WRONG" : "MISSED", ...r };
}
