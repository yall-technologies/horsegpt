import { normName } from "../../../../lib/breeding/inbreeding.ts";
import { MATCH } from "../config/limits.ts";

export type Known = { name: string; foaled: string | null; sex: string | null; color: string | null };
export type RecordHit = { id: string; name: string; percent: number; same: string[]; line: string };
const YEAR = /\b(?:19|20)\d{2}\b/;
const SIDE: Record<string, string> = { mare: "female", filly: "female", stallion: "male", colt: "male", gelding: "male", horse: "male" };
const year = (day: string | null) => YEAR.exec(day ?? "")?.[0] ?? null;
const side = (sex: string | null) => SIDE[sex?.toLowerCase() ?? ""] ?? null;
const clash = (a: string | null, b: string | null) => a !== null && b !== null && a !== b;

/** How sure it is that a registry record is this horse. The whole name must match; a different foaling year or sex rules it out.
 *  Nothing is ever joined from this: it only decides whether to ask. */
export function recordMatch(horse: Known, record: Known): { percent: number; same: string[] } | null {
  if (!normName(horse.name) || normName(horse.name) !== normName(record.name)) return null;
  const [hy, ry, hs, rs] = [year(horse.foaled), year(record.foaled), side(horse.sex), side(record.sex)];
  if (clash(hy, ry) || clash(hs, rs)) return null;
  const same = ["same registered name"];
  let percent: number = MATCH.name;
  if (hy && ry) { percent += MATCH.year; same.push("same foaling year"); }
  if (horse.color && record.color && horse.color.toLowerCase() === record.color.toLowerCase()) { percent += MATCH.color; same.push("same color"); }
  if (hs && rs) { percent += MATCH.sex; same.push(`both ${hs}`); }
  return { percent, same };
}
