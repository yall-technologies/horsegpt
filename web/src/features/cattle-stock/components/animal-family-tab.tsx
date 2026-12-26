// Family: parents, young, brothers and sisters, and breeding history.
import { Card } from "@core/ui/card";
import { ErrorState } from "@core/ui/error-state";
import { longDate } from "@/lib/care-dates";
import { stockLists } from "../data/rules";
import { allAnimals, type AnimalFile } from "../data/stock";
import type { Animal } from "../domain/types";
import { animalName, byTag, isHere } from "../domain/words";
import { BREEDING_STEPS, breedingText, canCarry, canSire } from "./animal-lines";
import { AnimalLinks } from "./animal-links";
import { BreedingForm } from "./breeding-form";
import { RecordList } from "./record-list";
import { RemoveLine } from "./remove-line";

export async function AnimalFamilyTab({ animal, file, today, edit }: { animal: Animal; file: AnimalFile; today: string; edit: boolean }) {
  const [all, { lists }] = await Promise.all([allAnimals(), stockLists()]);
  const find = (id: string | null) => all.rows.find((a) => a.id === id);
  const parent = (id: string | null, typed: string | null) => {
    const a = find(id);
    if (a) return <AnimalLinks animals={[a]} />;
    return <p className={typed ? "" : "text-muted"}>{typed ?? (all.failed && id ? "Can't be read right now." : "Not written down.")}</p>;
  };
  const siblings = animal.dam_id ? all.rows.filter((a) => a.dam_id === animal.dam_id && a.id !== animal.id).sort(byTag) : [];
  const sires = all.rows.filter((a) => a.owner_id === animal.owner_id && a.id !== animal.id && canSire(a.sex)).sort(byTag).map((a) => ({ id: a.id, label: animalName(a) }));
  const sireName = (id: string | null, typed: string | null) => { const a = find(id); return a ? animalName(a) : typed; };
  return (
    <div className="grid gap-5">
      {all.failed && <ErrorState title="Your animals can't be read right now" body="Nothing is lost. Try again in a minute." />}
      <Card className="grid gap-4">
        <section><h2 className="text-[17px]">Mother</h2>{parent(animal.dam_id, animal.dam_name)}</section>
        <section><h2 className="text-[17px]">Father</h2>{parent(animal.sire_id, animal.sire_name)}</section>
        <section><h2 className="text-[17px]">Young</h2>{file.young.length ? <AnimalLinks animals={[...file.young].sort(byTag)} /> : <p className="text-muted">{file.partFailed ? "Can't be read right now." : "No young on the list."}</p>}</section>
        <section><h2 className="text-[17px]">Brothers and sisters by the same mother</h2>{siblings.length ? <AnimalLinks animals={siblings} /> : <p className="text-muted">{all.failed ? "Can't be read right now." : "None on the list."}</p>}</section>
      </Card>
      {canCarry(animal.sex) && isHere(animal) && <Card><h2 className="mb-3 text-[17px]">Add to breeding history</h2><BreedingForm stockId={animal.id} today={today} sires={sires} sexes={lists.sex} /></Card>}
      {(canCarry(animal.sex) || file.breeding.length > 0) && (
        <section aria-labelledby="breeding-h" className="grid gap-2">
          <h2 id="breeding-h" className="text-[17px]">Breeding history</h2>
          {file.breeding.length === 0 ? !file.partFailed && <p className="text-muted">Nothing written down yet.</p> : (
            <RecordList lines={file.breeding.map((b) => ({ id: b.id, day: b.on_date, text: breedingText(b, sireName(b.sire_id, b.sire_name)), action: edit ? <RemoveLine row={b.id} table="breeding" label={`Delete ${BREEDING_STEPS[b.step]} from ${longDate(b.on_date)}`} /> : undefined }))} />
          )}
        </section>
      )}
    </div>
  );
}
