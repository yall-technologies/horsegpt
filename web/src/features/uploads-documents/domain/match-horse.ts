import { Match, MatchContext, RegistryHit, yearOf } from "./extract-core-shared";
import { normName } from "./norm-name";

function editDistance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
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
  if (pick.length) {
    const m = base(pick, "linked", byNo.length ? 0.99 : sameYear.length ? 0.96 : year ? 0.9 : 0.93);
    const ry = yearOf(pick[0].foaled);
    if (year && ry && ry !== year) m.conflict = `foal year: paper ${year}, registry ${ry}`;
    else if (normName(pick[0].name) !== key) m.conflict = `spelling: paper ${key}, registry ${normName(pick[0].name)}`;
    return m;
  }
  // Close spelling (one letter off) at the same foal year: linked, with the spelling asked about.
  const close = hits.filter((x) => key.length >= 6 && editDistance(normName(x.name), key) === 1 && (!year || !x.foaled || yearOf(x.foaled) === year));
  if (close.length) return { ...base(close, "linked", 0.9), conflict: `spelling: paper ${key}, registry ${normName(close[0].name)}` };
  if (own) return { status: "linked", confidence: 0.95, ids: [], recordId: own.id, duplicates: 0 };
  return { status: "new", confidence: 1, ids: [], recordId: null, duplicates: 0 };
}
