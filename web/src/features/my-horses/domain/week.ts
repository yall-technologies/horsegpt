export type WeekItem = { id: string; horseId: string; parts: string[]; at: string; href: string; urgent?: boolean };
export type WeekHorse = { id: string; name: string; happened: WeekItem[]; coming: WeekItem[] };
type Horse = { id: string; name: string; past?: boolean };

const newest = (a: WeekItem, b: WeekItem) => Number(b.urgent ?? false) - Number(a.urgent ?? false) || b.at.localeCompare(a.at);
const soonest = (a: WeekItem, b: WeekItem) => a.at.localeCompare(b.at);
const urgent = (h: WeekHorse) => Number(h.happened.some((i) => i.urgent));
const next = (h: WeekHorse) => h.coming[0]?.at ?? "9999";
const last = (h: WeekHorse) => h.happened[0]?.at ?? "";

/** Missing horses lead, then what is due soonest, then what happened latest. A sold or dead horse with nothing isn't counted as quiet. */
export function groupWeek(horses: Horse[], happened: WeekItem[], coming: WeekItem[]): { horses: WeekHorse[]; quiet: number } {
  const all = horses.map((h) => ({ id: h.id, name: h.name, past: h.past,
    happened: happened.filter((i) => i.horseId === h.id).sort(newest), coming: coming.filter((i) => i.horseId === h.id).sort(soonest) }));
  const busy = all.filter((h) => h.happened.length || h.coming.length);
  return {
    quiet: all.filter((h) => !h.past && !h.happened.length && !h.coming.length).length,
    horses: busy.sort((a, b) => urgent(b) - urgent(a) || next(a).localeCompare(next(b)) || last(b).localeCompare(last(a)) || a.name.localeCompare(b.name))
      .map(({ id, name, happened: done, coming: due }) => ({ id, name, happened: done, coming: due })),
  };
}
