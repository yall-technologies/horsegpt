// A horse said by what it looks like: "the bay mare", "my gelding", "the old black one", "the sorrel".
// One horse fits = that horse. Several, a blank detail, or none = unclear (none has an empty list), so the caller asks.
import { fold, taken, tokens, type Span, type Token } from "../words.ts";

export type DescribedHorse = { id: string; name: string; barnName?: string | null; breed?: string | null; sex?: string | null; color?: string | null; foalYear?: number | null };
export type Described<H> = { found: (Span & { horse: H })[]; unclear: (Span & { said: string; horses: H[] })[] };

const COLORS = new Set("bay sorrel chestnut black white gray grey roan blue red strawberry buckskin palomino dun grulla grullo cremello perlino brown champagne tobiano overo pinto spotted".split(" "));
const BREEDS: Record<string, string> = {
  paint: "paint", appaloosa: "appaloosa", appy: "appaloosa", "quarter": "quarter", qh: "quarter", thoroughbred: "thoroughbred",
  arab: "arab", arabian: "arab", morgan: "morgan", walker: "walking", walking: "walking", mustang: "mustang", pony: "pony",
};
const SEXES: Record<string, string> = { mare: "mare", gelding: "gelding", stallion: "stallion", stud: "stallion", colt: "colt", filly: "filly" };
const PLAIN_HEADS = new Set(["horse", "one", "pony"]);
const AGES = new Set("old older oldest young younger youngest little big other".split(" "));
const LEADS = new Set("the my our that this".split(" "));
/** Words before a description that make it somebody else's horse, or any horse at all. */
const NOT_MINE = new Set("a an another some any her his their whose what which".split(" "));
/** After a lone color ("the sorrel"), only these may follow. "the white fence" is not a horse. */
const AFTER_COLOR = new Set(("is was has had have get got gets getting due need needs for with on in at since this last next today yesterday tonight tomorrow and or too again "
  + "no sorry coggins shots shot teeth feet weight temp vet farrier vaccine wormer doing did does be been yet still now lately").split(" "));
/** After a plural used as a possessive: "the bay mares coggins". */
const OWNED = new Set("coggins shots shot teeth feet weight temp vet farrier vaccine wormer feed meds papers age color breed sire dam".split(" "));
const CORRECTION = /\b(?:no|sorry|i mean|i meant|actually|scratch that|rather)\b/;
const sameColor = (w: string) => (w === "grey" ? "gray" : w === "grullo" ? "grulla" : w);

type Want = { colors: string[]; breeds: string[]; sex: string | null; age: string | null };
type Hit = Span & { want: Want };

const bare = (w: string) => w.replace(/'s$/, "");

/** Reads the description that starts at word `at`; returns it and the word after it. */
function readAt(all: Token[], at: number, led: boolean): { hit: Hit; next: number } | null {
  const want: Want = { colors: [], breeds: [], sex: null, age: null };
  let i = at, end = at, head = false;
  for (; i < all.length; i++) {
    const w = bare(all[i]!.w), single = w.replace(/s$/, ""), after = bare(all[i + 1]?.w ?? "");
    if (AGES.has(w) && !head) { want.age = w; continue; }
    if (SEXES[w]) { want.sex = SEXES[w]!; head = true; end = ++i; break; }
    // "the mares" is a group; "the bay mares coggins" is one mare's.
    if (w !== single && SEXES[single] && OWNED.has(after)) { want.sex = SEXES[single]!; head = true; end = ++i; break; }
    if (COLORS.has(w)) { want.colors.push(sameColor(w)); end = i + 1; continue; }
    if (BREEDS[w]) { want.breeds.push(BREEDS[w]!); end = i + 1; if (w === "quarter" && after === "horse") { end = i + 2; i++; } continue; }
    if (PLAIN_HEADS.has(w) && (want.colors.length || want.breeds.length || want.age)) { head = true; end = ++i; }
    break;
  }
  const looks = want.colors.length + want.breeds.length;
  if (!head) {
    const next = all[end]?.w;
    if (!led || !looks || (next !== undefined && !AFTER_COLOR.has(next) && !all[end - 1]!.w.endsWith("'s"))) return null;
  }
  if (!head && !looks) return null;
  return { hit: { from: all[at]!.from, to: all[end - 1]!.to, want }, next: end };
}

/** true = fits, null = cannot tell (not on file), false = does not fit. */
function fits(h: DescribedHorse, want: Want): boolean | null {
  let unsure = false;
  const color = fold(h.color ?? "").replace(/grey/g, "gray"), breed = fold(h.breed ?? ""), sex = h.sex && h.sex !== "unknown" ? h.sex : null;
  if (want.sex) {
    if (!sex) unsure = true;
    else if (sex !== want.sex) return false;
  }
  for (const c of want.colors) {
    if (!color) unsure = true;
    else if (!color.split(/[^a-z]+/).includes(c)) return false;
  }
  for (const b of want.breeds) {
    if (color.includes(b) || breed.includes(b)) continue;
    if (breed) return false;
    unsure = true;
  }
  return unsure ? null : true;
}

export function describedHorses<H extends DescribedHorse>(message: string, horses: readonly H[], skip: readonly Span[] = []): Described<H> {
  const all = tokens(message), hits: Hit[] = [];
  for (let at = 0; at < all.length; at++) {
    const before = all[at - 1]?.w ?? "", w = bare(all[at]!.w);
    const led = LEADS.has(before);
    if (!led && !(COLORS.has(w) && !COLORS.has(bare(before)) && !AGES.has(before))) continue;
    if (!led && (NOT_MINE.has(before) || before.endsWith("'s"))) continue;
    if (led && NOT_MINE.has(all[at - 2]?.w ?? "")) continue;
    const read = readAt(all, at, led);
    if (!read) continue;
    hits.push({ ...read.hit, from: led ? all[at - 1]!.from : read.hit.from });
    at = read.next - 1;
  }
  // "the gray... no sorry, the blue roan": only the correction counts, and it takes the slip's words with it.
  const kept: Hit[] = [];
  let slip: number | null = null;
  hits.forEach((hit, i) => {
    const next = hits[i + 1];
    if (next && CORRECTION.test(fold(message.slice(hit.to, next.from)))) slip ??= hit.from;
    else {
      kept.push(slip === null ? hit : { ...hit, from: slip });
      slip = null;
    }
  });
  const out: Described<H> = { found: [], unclear: [] };
  for (const hit of kept) {
    const span = { from: hit.from, to: hit.to };
    // Beside a name ("my gelding Boone") the name says who; the description only repeats it.
    const named = skip.some((s) => taken(span, [s]) || /^[\s,(]*$/.test(message.slice(Math.min(s.to, span.to), Math.max(s.from, span.from))));
    if (named) continue;
    const sure = horses.filter((h) => fits(h, hit.want) === true), maybe = horses.filter((h) => fits(h, hit.want) === null);
    let pool = sure;
    if ((hit.want.age === "oldest" || hit.want.age === "youngest") && !maybe.length && sure.every((h) => h.foalYear)) {
      const years = sure.map((h) => h.foalYear!), wanted = hit.want.age === "oldest" ? Math.min(...years) : Math.max(...years);
      pool = sure.filter((h) => h.foalYear === wanted);
    }
    if (pool.length === 1 && !maybe.length && hit.want.age !== "other") out.found.push({ horse: pool[0]!, ...span });
    else out.unclear.push({ said: message.slice(span.from, span.to), horses: [...pool, ...maybe], ...span });
  }
  return out;
}
