// Everything written down about one animal that this person may see, newest first.
import { EmptyState } from "@core/ui/empty-state";
import type { AnimalFile } from "../data/stock";
import type { Rights } from "../data/barns";
import type { Animal } from "../domain/types";
import { statusOf } from "../domain/words";
import { breedingText, careText, costText, usedText, weightText } from "./animal-lines";
import { RecordList, type RecordLine } from "./record-list";

export function AnimalStory({ animal, file, rights }: { animal: Animal; file: AnimalFile; rights: Rights }) {
  const lines: RecordLine[] = [
    ...file.use.map((u) => ({ id: `u${u.id}`, day: u.used_on, text: `Used: ${usedText(u)}` })),
    ...(rights.health ? file.care.map((c) => ({ id: `c${c.id}`, day: c.given_on, text: `Care: ${careText(c)}` })) : []),
    ...(rights.health ? file.notes.map((n) => ({ id: `n${n.id}`, day: n.noted_on, text: `Health note: ${n.note}` })) : []),
    ...file.weights.map((w) => ({ id: `w${w.id}`, day: w.weighed_on, text: `Weighed: ${weightText(w)}` })),
    ...file.breeding.map((b) => ({ id: `b${b.id}`, day: b.on_date, text: `Breeding: ${breedingText(b, b.sire_name)}` })),
    ...(rights.money ? file.costs.map((c) => ({ id: `m${c.id}`, day: c.on_date, text: `Money: ${costText(c)}` })) : []),
    ...(animal.bought_on ? [{ id: "bought", day: animal.bought_on, text: animal.bought_from ? `Bought from ${animal.bought_from}` : "Bought" }] : []),
    ...(animal.status_on && animal.status !== "active" ? [{ id: "status", day: animal.status_on, text: [`Marked ${statusOf(animal).toLowerCase()}`, animal.status_note].filter(Boolean).join(" · ") }] : []),
  ].sort((a, b) => b.day.localeCompare(a.day));
  if (lines.length === 0) return file.partFailed ? null : <EmptyState icon="clock" title="Nothing written down yet" body="Log its use, care or weight and it all shows here." action={{ label: "Log use", href: `/stock/${animal.id}` }} />;
  return <section aria-labelledby="story-h" className="grid gap-2"><h2 id="story-h" className="text-[17px]">Everything</h2><RecordList lines={lines} /></section>;
}
