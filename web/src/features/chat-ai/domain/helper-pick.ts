import { AREAS, AREA_BY_SLUG, type AreaSlug } from "@/lib/areas";
import { dueWords, daysBetween } from "@/lib/care-dates";
import { kindOf } from "@/lib/care-kinds";
import { HELPER_QUESTIONS, URGENT_AREAS, fillName, type HorseFacts } from "./helper-questions";

// Picks what a helper asks next, from what is on file. Pure: the screens pass in the data.

const BARE_6 = 6;
const BARE_14 = 14;
type HorseLite = { id: string; name: string; barnName: string | null; sex: string | null };
type RecordLite = { animalId: string | null; kind: string; details: { product?: string } };
type ItemLite = { id: string; animalId: string | null; area: AreaSlug; kind: string; title: string; on: string; next: boolean };
type AnswerLite = { questionKey: string; animalId: string | null };

export type PromptChip = { label: string; primary?: boolean; href?: string; index: number };
export type HelperPrompt = {
  key: string; area: AreaSlug; horseId: string | null; horseName: string | null;
  text: string; why?: string; chips: PromptChip[]; pickDate: boolean;
  /** For "is it done?" questions about a calendar item. */
  itemId?: string; on?: string;
};

const nameOf = (h: HorseLite) => h.barnName?.trim() || h.name;
const answeredKey = (key: string, animalId: string | null) => `${key}|${animalId ?? ""}`;
export const chatHref = (area: AreaSlug, text: string, horseName: string | null) =>
  `/chat?q=${encodeURIComponent(`${AREA_BY_SLUG[area].helperName}${horseName ? `, about ${horseName}` : ""}: ${text} `)}`;

export function factsFor(horse: HorseLite, records: RecordLite[], items: ItemLite[]): HorseFacts {
  const mine = records.filter((r) => r.animalId === horse.id);
  return {
    sex: horse.sex,
    kinds: new Set(mine.map((r) => r.kind)),
    products: new Set(mine.map((r) => (r.details.product ?? "").toLowerCase()).filter(Boolean)),
    dueKinds: new Set(items.filter((i) => i.animalId === horse.id).map((i) => i.kind)),
  };
}

/** "Is it done?" prompts for items overdue or due within `soonDays`, most urgent first. */
function duePrompts(items: ItemLite[], horses: HorseLite[], today: string, done: Set<string>, soonDays: number): HelperPrompt[] {
  const byId = new Map(horses.map((h) => [h.id, h]));
  return items
    .filter((i) => i.next && kindOf(i.kind) && daysBetween(today, i.on) <= soonDays && !done.has(answeredKey(`due:${i.id}:${i.on}`, i.animalId)))
    .sort((a, b) => a.on.localeCompare(b.on))
    .map((i) => {
      const horse = i.animalId ? byId.get(i.animalId) ?? null : null;
      const hn = horse ? nameOf(horse) : null;
      const when = dueWords(i.on, today).toLowerCase();
      const text = `${i.title}${hn ? ` for ${hn}` : ""} is ${when.startsWith("in ") || when === "today" || when === "tomorrow" ? `due ${when}` : when}. Is it booked or done?`;
      return {
        key: `due:${i.id}:${i.on}`, area: i.area, horseId: i.animalId, horseName: hn, text, itemId: i.id, on: i.on, pickDate: false,
        why: "Already done writes it on the record and puts the next one on the calendar.",
        chips: [
          { label: "Already done", primary: true, index: 0 },
          { label: "Remind me in 3 days", index: 1 },
          { label: "Help me book it", href: chatHref(i.area, `Help me book ${i.title.toLowerCase()}${hn ? ` for ${hn}` : ""}.`, hn), index: 2 },
        ],
      };
    });
}

export function pickPrompts(p: {
  area?: AreaSlug | null; horses: HorseLite[]; records: RecordLite[]; items: ItemLite[]; answers: AnswerLite[];
  today: string; limit?: number; horseId?: string | null;
}): HelperPrompt[] {
  const limit = p.limit ?? BARE_6;
  const done = new Set(p.answers.map((a) => answeredKey(a.questionKey, a.animalId)));
  const horses = p.horseId ? p.horses.filter((h) => h.id === p.horseId) : p.horses;
  const items = p.area ? p.items.filter((i) => i.area === p.area) : p.items;
  const out: HelperPrompt[] = duePrompts(p.horseId ? items.filter((i) => i.animalId === p.horseId) : items, p.horses, p.today, done, BARE_14);

  const order: AreaSlug[] = p.area ? [p.area] : [...URGENT_AREAS, ...AREAS.map((a) => a.slug).filter((s) => !URGENT_AREAS.includes(s))];
  for (const area of order) {
    for (const q of HELPER_QUESTIONS.filter((x) => x.area === area)) {
      const targets: (HorseLite | null)[] = q.perHorse ? horses : [null];
      for (const h of targets) {
        if (out.length >= limit) return out;
        if (q.perHorse && !h) continue;
        if (done.has(answeredKey(q.key, h?.id ?? null))) continue;
        if (h && q.askIf && !q.askIf(factsFor(h, p.records, p.items))) continue;
        const hn = h ? nameOf(h) : null;
        const text = fillName(q.text, hn);
        out.push({
          key: q.key, area: q.area, horseId: h?.id ?? null, horseName: hn, text, why: q.why, pickDate: Boolean(q.pickDate),
          chips: q.chips.map((c, index) => ({
            label: c.label, primary: c.primary, index,
            href: c.effect.t === "chat" ? chatHref(q.area, text, hn)
              : c.effect.t === "form" ? (h ? `/care/${h.id}?tab=${c.effect.tab ?? "vet"}&add=${c.effect.kind ?? ""}#add` : `/areas/${q.area}#add`)
              : undefined,
          })),
        });
      }
    }
  }
  return out.slice(0, limit);
}
