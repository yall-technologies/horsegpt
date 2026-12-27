// One horse's story: everything with a date, newest first.
export const SHOWS = [["all", "Everything"], ["milestone", "Milestones"], ["result", "Results"], ["care", "Health and notes"], ["photo", "Photos and videos"], ["people", "People"]] as const;
export type Show = (typeof SHOWS)[number][0];
export type StoryItem = { id: string; day: string; kind: Exclude<Show, "all"> | "life"; label: string; title: string; note: string | null; yearOnly?: boolean; video?: string };
export type Run = { day: string | null; place: number | null; cents: number | null };
export type Season = { year: string; runs: number; wins: number; placed: number; cents: number };
const YEAR = "2000".length;
const PLACED = 3;

export const showOf = (typed: string | undefined): Show => SHOWS.find(([k]) => k === typed)?.[0] ?? "all";
export function storyOrder(items: StoryItem[], show: Show): StoryItem[] {
  return items.filter((i) => show === "all" || i.kind === show).sort((a, b) => b.day.localeCompare(a.day) || a.id.localeCompare(b.id));
}

/** How many lines to show: the number in the address, never fewer than Admin's first page. */
export const moreRows = (typed: string | undefined, first: number): number => Math.max(first, Number.isSafeInteger(Number(typed)) ? Number(typed) : first);

/** Photos added on one day become one line. */
export function photoDays(photos: { id: string; day: string }[]): StoryItem[] {
  const byDay = new Map<string, number>();
  for (const p of photos) byDay.set(p.day, (byDay.get(p.day) ?? 0) + 1);
  return [...byDay].map(([day, n]) => ({ id: `photo-${day}`, day, kind: "photo", label: "Photos", title: n === 1 ? "1 photo" : `${n} photos`, note: null }));
}

/** Each year's runs from the results on the horse, newest year first. A result with no date can't be put in a year. */
export function seasons(runs: Run[]): Season[] {
  const by = new Map<string, Season>();
  for (const r of runs) {
    if (!r.day) continue;
    const year = r.day.slice(0, YEAR);
    const s = by.get(year) ?? { year, runs: 0, wins: 0, placed: 0, cents: 0 };
    s.runs += 1;
    if (r.place === 1) s.wins += 1;
    if (r.place && r.place <= PLACED) s.placed += 1;
    s.cents += r.cents ?? 0;
    by.set(year, s);
  }
  return [...by.values()].sort((a, b) => b.year.localeCompare(a.year));
}
