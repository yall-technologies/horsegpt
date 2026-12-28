import { STOCK_KINDS, STOCK_SEXES, STOCK_STATUSES, STOCK_USES } from "../../../../lib/stock-use.ts";
import type { Animal, ListKey, OwnWord } from "./types.ts";

// Lists are words: Admin's list first, then the member's own. The database keeps a fixed key for the words it has always known, and
// any other word as "other" with the word beside it, so old records and new lists read the same.
type Pairs = readonly (readonly [string, string])[];
const KNOWN: Partial<Record<ListKey, Pairs>> = { kind: STOCK_KINDS, use: STOCK_USES, sex: STOCK_SEXES, status: STOCK_STATUSES };
export const OTHER = "Other";
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** "Cattle; Goat" as a list, without empties or doubles. */
export function splitWords(raw: string): string[] {
  const out: string[] = [];
  for (const w of raw.split(";").map((x) => x.trim()).filter(Boolean)) if (!out.some((o) => same(o, w))) out.push(w);
  return out;
}
/** "Cattle=283; Goat=150" as pairs. */
export const splitPairs = (raw: string): [string, string][] => splitWords(raw).flatMap((w) => { const at = w.indexOf("="); return at > 0 ? [[w.slice(0, at).trim(), w.slice(at + 1).trim()] as [string, string]] : []; });

/** What a picker offers: Admin's words, the member's own, then Other at the end. */
export function options(admin: string[], own: OwnWord[], list: ListKey): string[] {
  const words = [...admin, ...own.filter((o) => o.list === list).map((o) => o.word)].filter((w, i, all) => all.findIndex((x) => same(x, w)) === i);
  return [...words.filter((w) => !same(w, OTHER)), ...(words.some((w) => same(w, OTHER)) ? [OTHER] : [])];
}
/** A picked word as the database keeps it: its fixed key, or "other" and the word itself. */
export function keyFor(list: "kind" | "use" | "sex", word: string | null): { key: string | null; other: string | null } {
  const w = (word ?? "").trim();
  if (!w) return { key: null, other: null };
  const known = KNOWN[list]?.find(([k, label]) => k !== "other" && (same(label, w) || same(k, w)));
  if (known) return { key: known[0], other: null };
  return { key: "other", other: same(w, OTHER) ? null : w };
}
const show = (list: ListKey, key: string | null, other: string | null) => (key === "other" ? other ?? OTHER : KNOWN[list]?.find(([k]) => k === key)?.[1] ?? key);
export const kindOf = (a: Pick<Animal, "kind" | "kind_other">) => show("kind", a.kind, a.kind_other) ?? "";
export const usedFor = (a: Pick<Animal, "use_for" | "use_other">) => show("use", a.use_for, a.use_other);
export const sexOf = (a: Pick<Animal, "sex" | "sex_other">) => show("sex", a.sex, a.sex_other);
export const statusOf = (a: Pick<Animal, "status" | "status_label">) => a.status_label ?? show("status", a.status, null) ?? a.status;
/** Admin's statuses. One the database doesn't know says what it acts like, "Sick pen=Resting"; without that it is left out. */
export const adminStatuses = (raw: string): OwnWord[] => splitWords(raw).flatMap((w) => {
  const [word = "", like = word] = w.split("=").map((x) => x.trim()), known = STOCK_STATUSES.find(([k, label]) => same(label, like) || same(k, like));
  return word && known ? [{ id: word, list: "status" as const, word, acts_as: known[0] }] : [];
});
/** A picked status as the key it acts like, with the member's own word beside it. */
export function statusFor(word: string, own: OwnWord[]): { status: string; label: string | null } | null {
  const known = STOCK_STATUSES.find(([k, label]) => same(label, word) || same(k, word));
  if (known) return { status: known[0], label: null };
  const mine = own.find((o) => o.list === "status" && same(o.word, word));
  return mine?.acts_as ? { status: mine.acts_as, label: mine.word } : null;
}
export const isHere = (a: Pick<Animal, "status">) => a.status === "active" || a.status === "resting";
export const animalName = (a: Pick<Animal, "tag" | "name">) => (a.name ? `${a.name} (tag ${a.tag})` : `Tag ${a.tag}`);
/** Tags in the order people read them: 2 before 10. */
export const byTag = (a: { tag: string }, b: { tag: string }) => a.tag.localeCompare(b.tag, "en", { numeric: true });
export function matches(a: Animal, q: string): boolean {
  const need = q.trim().toLowerCase();
  return !need || [a.tag, a.name, a.official_id, a.breed, a.color, kindOf(a), usedFor(a), sexOf(a), statusOf(a), a.notes].some((v) => v?.toLowerCase().includes(need));
}
