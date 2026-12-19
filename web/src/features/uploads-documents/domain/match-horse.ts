import { type Match, type MatchContext, type RegistryHit, yearOf } from "./extract-core-shared.ts";
import { normName } from "./norm-name.ts";

/** Edit distance returned when two names are too far apart to compare. */
const TOO_FAR = 9;
/** Names this long or longer may match a registry name one letter off. */
const MIN_NAME_FOR_SPELLING = 6;
const CONFIDENCE = { regNo: 0.99, sameYear: 0.96, otherYear: 0.9, nameOnly: 0.93, spelling: 0.9 } as const;

function editDistance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return TOO_FAR;
  // Two rolling rows of the edit table: prev = row i-1, cur = row i.
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++)
      cur[j] = Math.min((prev[j] ?? 0) + 1, (cur[j - 1] ?? 0) + 1, (prev[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length] ?? 0;
}

// Matches one horse read from a paper. Order: member's own record by number, registry by number,
// registry by name plus foal year, then close spellings. Never merges on a guess: a name-only hit is "maybe".
export function matchHorse(h: { name: string; reg_no?: string | null; year?: string | null }, ctx: MatchContext): Match {
  const key = normName(h.name);
  const own = ctx.records.find((r) => r.kind === "horse" && ((h.reg_no && r.reg_no === h.reg_no) || normName(r.name) === key));
  const hits = ctx.hits[key] ?? []; // registry search results for this name (may include close spellings)
  const byNo = h.reg_no ? hits.filter((x) => x.reg_no === h.reg_no) : [];
  const sameName = hits.filter((x) => normName(x.name) === key);
  const year = h.year && h.year !== "1901" ? h.year : null;
  const sameYear = year ? sameName.filter((x) => yearOf(x.foaled) === year) : [];
  const pick = byNo.length ? byNo : sameYear.length ? sameYear : sameName;
  const base = (list: RegistryHit[], status: Match["status"], confidence: number): Match => ({
    status, confidence, ids: list.map((x) => x.horse_id), recordId: own?.id ?? null, duplicates: Math.max(0, list.length - 1),
    registryName: list[0]?.name, registryYear: yearOf(list[0]?.foaled), registryColor: list[0]?.color ?? null, registrySex: list[0]?.sex ?? null,
  });
  const top = pick[0];
  if (top) {
    const m = base(pick, "linked", byNo.length ? CONFIDENCE.regNo : sameYear.length ? CONFIDENCE.sameYear : year ? CONFIDENCE.otherYear : CONFIDENCE.nameOnly);
    const ry = yearOf(top.foaled);
    if (year && ry && ry !== year) m.conflict = `foal year: paper ${year}, registry ${ry}`;
    else if (normName(top.name) !== key) m.conflict = `spelling: paper ${key}, registry ${normName(top.name)}`;
    return m;
  }
  // Close spelling (one letter off) at the same foal year: linked, with the spelling asked about.
  const close = hits.filter((x) => key.length >= MIN_NAME_FOR_SPELLING && editDistance(normName(x.name), key) === 1 && (!year || !x.foaled || yearOf(x.foaled) === year));
  if (close[0]) return { ...base(close, "linked", CONFIDENCE.spelling), conflict: `spelling: paper ${key}, registry ${normName(close[0].name)}` };
  if (own) return { status: "linked", confidence: 0.95, ids: [], recordId: own.id, duplicates: 0 };
  return { status: "new", confidence: 1, ids: [], recordId: null, duplicates: 0 };
}
