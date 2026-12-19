// Spoken or typed words about a horse ("yegua alazana, nacida en 2019", "chestnut QH mare 2019") to saved keys, and
// back to words in the listener's language. Keys come from the one words list (word_lists), so English and Spanish
// land on the same record. Horse names are never matched or translated.
export type Word = { key: string; label: string; aliases: string[] };
export type WordLists = Partial<Record<"species" | "sex" | "breed" | "color", Word[]>>;
export type Heard = { sex?: string; color?: string; breed?: string; species?: string; foal_year?: number };

const LONGEST = 4;
const FIRST_YEAR = 1900;
const YEAR = /\b(19|20)\d{2}\b/;
const PLAIN: Record<string, string> = { á: "a", é: "e", í: "i", ó: "o", ú: "u", ü: "u", ñ: "n" };
const ORDER: (keyof WordLists)[] = ["breed", "color", "sex", "species"];

export function fold(s: string): string {
  return s.toLowerCase().replace(/[áéíóúüñ]/g, (c) => PLAIN[c] ?? c).replace(/[^a-z0-9]+/g, " ").trim();
}

function find(words: Word[], phrase: string): string | undefined {
  return words.find((w) => fold(w.label) === phrase || w.aliases.some((a) => fold(a) === phrase))?.key;
}

export function parseSpoken(text: string, lists: WordLists, thisYear: number): Heard {
  const out: Heard = {};
  const year = text.match(YEAR);
  if (year) {
    const y = Number(year[0]);
    if (y >= FIRST_YEAR && y <= thisYear) out.foal_year = y;
  }
  const tokens = fold(text).split(" ").filter(Boolean);
  const used = new Set<number>();
  for (let n = LONGEST; n >= 1; n -= 1) {
    for (let i = 0; i + n <= tokens.length; i += 1) {
      if ([...Array(n).keys()].some((k) => used.has(i + k))) continue;
      const phrase = tokens.slice(i, i + n).join(" ");
      for (const list of ORDER) {
        if (out[list]) continue;
        const key = find(lists[list] ?? [], phrase);
        if (key) {
          out[list] = key;
          for (let k = 0; k < n; k += 1) used.add(i + k);
          break;
        }
      }
    }
  }
  return out;
}

const labelOf = (lists: WordLists, list: keyof WordLists, key?: string) => (key ? lists[list]?.find((w) => w.key === key)?.label : undefined);

// "chestnut Quarter Horse mare, 2019" in English; "yegua alazán Cuarto de Milla, 2019" in Spanish (sex first).
export function describe(h: Heard, lists: WordLists, lang: string): string {
  const sex = labelOf(lists, "sex", h.sex)?.toLowerCase();
  const color = labelOf(lists, "color", h.color)?.toLowerCase();
  const breed = labelOf(lists, "breed", h.breed);
  const parts = lang === "es" ? [sex, color, breed] : [color, breed, sex];
  const words = parts.filter(Boolean).join(" ");
  return [words, h.foal_year ? String(h.foal_year) : ""].filter(Boolean).join(", ");
}
