// Walkthrough 2.98 / 2.100 / 2.99: free typing made duplicates ("Quarter Horse" and "Quarter Horses" on the same
// account, "Baby Bear or crook" saved as one barn name). Every place that saves a horse's breed, name or barn name
// runs through here, so QH / quarterhorse / AQHA all land on one value and a second copy of a horse is caught.

const BREEDS: [string, string[]][] = [
  ["Quarter Horse", ["qh", "aqha", "quarterhorse", "quarter horse", "quarter", "american quarter horse"]],
  ["Paint Horse", ["paint", "apha", "american paint horse", "paint horse"]],
  ["Thoroughbred", ["tb", "thoroughbred", "jockey club", "throughbred", "thorobred"]],
  ["Appaloosa", ["appy", "aphc", "appaloosa", "appaloosa horse"]],
  ["Arabian", ["arab", "arabian", "aha", "arabian horse"]],
  ["Half Arabian", ["half arab", "half arabian", "half-arabian"]],
  ["Morgan", ["morgan", "morgan horse"]],
  ["Mustang", ["mustang", "blm mustang", "wild mustang"]],
  ["Palomino Horse", ["phba", "palomino horse"]],
  ["Buckskin", ["ibha", "buckskin horse"]],
  ["Pony of the Americas", ["poa", "pony of the americas"]],
  ["Tennessee Walking Horse", ["twh", "walker", "tennessee walker", "tennessee walking horse"]],
  ["Missouri Fox Trotter", ["fox trotter", "foxtrotter", "mfth", "missouri fox trotter"]],
  ["Standardbred", ["standardbred", "stb"]],
  ["Warmblood", ["warmblood", "wb"]],
  ["Friesian", ["friesian", "fresian"]],
  ["Percheron", ["percheron"]],
  ["Clydesdale", ["clydesdale", "clyde"]],
  ["Belgian", ["belgian", "belgian draft"]],
  ["Gypsy Vanner", ["gypsy", "vanner", "gypsy vanner", "gypsy cob"]],
  ["Andalusian", ["andalusian", "pure spanish horse"]],
  ["Mule", ["mule", "molly mule", "john mule"]],
  ["Donkey", ["donkey", "burro", "mini donkey"]],
  ["Miniature Horse", ["mini", "miniature", "amha", "amhr", "miniature horse", "mini horse"]],
  ["Grade", ["grade", "unregistered", "grade horse"]],
];
const KEY = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const ALIAS = new Map<string, string>();
for (const [name, alts] of BREEDS) { ALIAS.set(KEY(name), name); for (const a of alts) ALIAS.set(KEY(a), name); }

export const BREED_NAMES = BREEDS.map(([n]) => n);

/** One value per breed: "QH", "quarterhorse", "Quarter Horses", "AQHA" -> "Quarter Horse". Unknown breeds keep the
 *  member's own words (tidied), so a breed we don't list is never lost. */
export function normalizeBreed(raw: string | null | undefined): string | null {
  const s = String(raw ?? "").trim();
  if (!s) return null;
  const k = KEY(s);
  const hit = ALIAS.get(k) ?? ALIAS.get(k.replace(/s$/, "")) ?? ALIAS.get(k.replace(/ (horse|horses)$/, ""));
  if (hit) return hit;
  return s.replace(/\s+/g, " ").slice(0, 60);
}

/** "Baby Bear or crook" / "Baby Bear aka Crook" / "Baby Bear / Crook": the first is the barn name, the rest are
 *  other names the barn uses (kept, not thrown away). */
export function splitBarnName(raw: string | null | undefined): { barn: string | null; also: string[] } {
  const s = String(raw ?? "").replace(/\s+/g, " ").trim();
  if (!s) return { barn: null, also: [] };
  const parts = s.split(/\s+(?:or|aka|a\.k\.a\.)\s+|\s*\/\s*/i).map((p) => p.trim()).filter(Boolean);
  return { barn: (parts[0] ?? s).slice(0, 60), also: parts.slice(1) };
}

/** Same horse name for duplicate checks: case, spaces and punctuation don't count. */
export const sameName = (a: string | null | undefined, b: string | null | undefined) =>
  !!a && !!b && KEY(a).replace(/ /g, "") === KEY(b).replace(/ /g, "");

type Row = { id: string; name: string | null; barn_name: string | null };
/** The member's horse this name or barn name already belongs to (other than `exceptId`), or null. */
export function findDuplicate(rows: Row[], name: string | null, barn: string | null, exceptId?: string): Row | null {
  return rows.find((r) => r.id !== exceptId && ((name && (sameName(r.name, name) || sameName(r.barn_name, name)))
    || (barn && (sameName(r.barn_name, barn) || sameName(r.name, barn))))) ?? null;
}
