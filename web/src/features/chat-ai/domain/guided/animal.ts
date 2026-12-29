// "The old mare", "the white goat": the AI picks which of the member's own animals is meant, from a short list with "none of these".
// Its pick only counts when the records prove it: every word of the phrase is on file for that animal, and fits no other.
import { describedHorses, fold, horsesIn, pick, taken, tokens, type DescribedHorse, type GuidedWords, type PickLimits, type Say, type Span, type Token } from "./pieces/index.ts";
import { THEIRS } from "./cards/theirs.ts";
import type { Stock } from "./records.ts";

type Age = "oldest" | "youngest" | "older" | "younger" | "old" | "young";
type Phrase = Span & { said: string; head: string; stock: boolean; colors: string[]; breeds: string[]; age: Age | null };
/** `call`: what to write in place of the phrase. `about`: what is on file, for the list and for the answer. */
type Animal = { id: string; call: string; about: string; kinds: string[]; colors: string[]; breed: string; year: number | null; blank: boolean };
export type Meant = { message: string; note: string | null };

const HORSE_HEADS = "horse mare gelding stallion stud colt filly pony".split(" ");
const STOCK_HEADS = "goat sheep steer heifer cow bull calf".split(" ");
/** Said of people too, so these need a coat or a breed beside them. */
const LOOSE_HEADS: Record<string, string[]> = { girl: ["mare", "filly"], gal: ["mare", "filly"], lady: ["mare", "filly"], boy: ["gelding", "stallion", "colt"], fella: ["gelding", "stallion", "colt"], one: [] };
const COLORS = new Set("bay sorrel chestnut black white gray roan blue red strawberry buckskin palomino dun grulla cremello perlino brown champagne tobiano overo pinto spotted brindle tan yellow cream".split(" "));
const BREEDS: Record<string, string> = { paint: "paint", appaloosa: "appaloosa", appy: "appaloosa", quarter: "quarter", thoroughbred: "thoroughbred", arab: "arab", arabian: "arab", morgan: "morgan", mustang: "mustang" };
const AGES: Record<string, Age> = { old: "old", elderly: "old", aged: "old", senior: "old", oldest: "oldest", older: "older", elder: "older", young: "young", youngest: "youngest", younger: "younger" };
const LEADS = new Set(["the", "my", "our"]);
const SAME: Record<string, string> = { grey: "gray", grullo: "grulla", stud: "stallion", colored: "", coloured: "" };
const MOST_BETWEEN = 4, PAIR = 2;
/** "Old" says little when two are nearly the same age, so the oldest has to be this many years ahead. */
const YEARS_APART = 5;
const plain = (word: string) => { const bare = word.replace(/'s$/, ""); return SAME[bare] ?? bare; };

/** The phrase that starts at a "the" or "my", when every word of it is one the records could hold. */
function phraseAt(message: string, all: readonly Token[], at: number): Phrase | null {
  const out = { colors: [] as string[], breeds: [] as string[], age: null as Age | null };
  for (let i = at + 1; i < all.length && i <= at + 1 + MOST_BETWEEN; i++) {
    const word = plain(all[i]!.w), stock = STOCK_HEADS.includes(word);
    if (word === "") continue;
    if (stock || HORSE_HEADS.includes(word) || LOOSE_HEADS[word]) {
      if (!out.colors.length && !out.breeds.length && (!out.age || LOOSE_HEADS[word])) return null;
      return { ...out, from: all[at]!.from, to: all[i]!.to, said: message.slice(all[at]!.from, all[i]!.to).replace(/['\u2019]s$/, ""), head: word, stock };
    }
    if (COLORS.has(word)) out.colors.push(word);
    else if (BREEDS[word]) out.breeds.push(BREEDS[word]!);
    else if (AGES[word] && !out.age) out.age = AGES[word]!;
    else return null;
  }
  return null;
}

/** The one description in a message that names no horse. Two of them, or somebody else's horse, is left alone. */
function phraseIn(message: string, horses: readonly DescribedHorse[]): Phrase | null {
  const named = horsesIn(message, horses);
  if (THEIRS.test(message) || named.found.length || named.unclear.length) return null;
  const all = tokens(message), found = all.flatMap((t, at) => (LEADS.has(t.w) ? phraseAt(message, all, at) ?? [] : []));
  const one = found[0];
  // One the word readers already settle needs no AI.
  if (!one || found.length > 1 || describedHorses(message, horses).found.some((f) => taken(f, [one]))) return null;
  return one;
}

const words = (text: string | null | undefined) => fold(text ?? "").split(/[^a-z]+/).filter(Boolean).map(plain);
const lineOf = (parts: (string | number | null | undefined | false)[]) => parts.filter(Boolean).join(", ");

const horseAnimal = (h: DescribedHorse): Animal => ({
  id: h.id, call: h.barnName?.trim() || h.name, kinds: [h.sex ?? ""], colors: words(h.color), breed: fold(h.breed ?? ""), year: h.foalYear ?? null, blank: !h.sex || h.sex === "unknown",
  about: lineOf([h.color, h.breed, h.sex !== "unknown" && h.sex, h.foalYear && `born ${h.foalYear}`]),
});
const stockAnimal = (s: Stock): Animal => {
  const kind = s.kind === "other" ? s.kind_other ?? "" : s.kind;
  return { id: s.id, call: `#${s.tag}`, kinds: [kind, s.sex ?? "", ...(/\bcalf\b/i.test(s.notes ?? "") ? ["calf"] : [])].map(fold), colors: words(s.color), breed: "", year: s.born_on ? Number(s.born_on.split("-")[0]) : null,
    blank: !s.kind || (s.kind === "cattle" && !s.sex), about: lineOf([s.color, s.sex ?? kind]) };
};

/** Does what is on file fit the phrase, its age aside? null = something is not on file, so it can't be told. */
function fits(animal: Animal, phrase: Phrase): boolean | null {
  const kinds = LOOSE_HEADS[phrase.head] ?? (phrase.head === "horse" || phrase.head === "pony" ? [] : [phrase.head]);
  let unsure = false;
  if (kinds.length && !kinds.some((k) => animal.kinds.includes(k))) {
    if (!animal.blank) return false;
    unsure = true;
  }
  for (const color of phrase.colors) {
    if (!animal.colors.length) unsure = true;
    else if (!animal.colors.includes(color)) return false;
  }
  for (const breed of phrase.breeds) {
    if (animal.colors.includes(breed)) continue;
    if (!animal.breed) unsure = true;
    else if (!animal.breed.includes(breed)) return false;
  }
  return unsure ? null : true;
}

/** The one animal the records leave, or null: two that fit, a blank on file, or ages too close to tell. */
function proven(phrase: Phrase, animals: readonly Animal[]): Animal | null {
  const pool = animals.filter((a) => fits(a, phrase) !== false);
  if (pool.some((a) => fits(a, phrase) === null)) return null;
  if (pool.length < PAIR) return pool[0] ?? null;
  if (!phrase.age || pool.some((a) => a.year === null)) return null;
  const old = phrase.age.startsWith("old"), sorted = [...pool].sort((a, b) => (old ? a.year! - b.year! : b.year! - a.year!));
  const apart = Math.abs(sorted[0]!.year! - sorted[1]!.year!);
  if (phrase.age.endsWith("er")) return pool.length === PAIR && apart > 0 ? sorted[0]! : null;
  return apart >= (phrase.age.endsWith("est") ? 1 : YEARS_APART) ? sorted[0]! : null;
}

export type AnimalDeps = { horses: readonly DescribedHorse[] | null; stock: () => Promise<readonly Stock[] | null>; words: GuidedWords; limits: PickLimits };
const NONE = "None of these, or somebody else's animal";

/** The message with the phrase replaced by the animal's name, or as it was when the AI and the records don't agree on one. */
export async function meantAnimal(say: Say, message: string, deps: AnimalDeps): Promise<Meant> {
  const same: Meant = { message, note: null }, phrase = deps.horses && phraseIn(message, deps.horses);
  if (!phrase) return same;
  const rows = phrase.stock ? await deps.stock() : null;
  if (phrase.stock && !rows) return same;
  const animals = rows ? rows.map(stockAnimal) : deps.horses!.map(horseAnimal), one = proven(phrase, animals);
  if (!one) return same;
  // The one the records prove is always on the list, beside others that differ, so the AI has a real choice.
  const others = animals.filter((a) => a !== one && a.about), list = animals.filter((a) => a === one || others.slice(0, deps.limits.most - 1).includes(a));
  const question = `Which animal does the member mean by "${phrase.said}"?`;
  const picked = await pick(say, { message, question, choices: list.map((a) => ({ id: a.id, text: `${a.call}: ${a.about}` })), none: NONE }, deps.words, deps.limits);
  if (typeof picked === "string" || picked.id !== one.id) return same;
  const owns = /['\u2019]s$/.test(message.slice(phrase.from, phrase.to)) ? "'s" : "";
  return { message: `${message.slice(0, phrase.from)}${one.call}${owns}${message.slice(phrase.to)}`, note: `I took "${phrase.said}" to mean ${one.call} (${one.about}).` };
}
