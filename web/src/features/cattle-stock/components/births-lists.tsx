import Link from "next/link";
import { Card } from "@core/ui/card";
import { dueWords, longDate } from "@/lib/care-dates";
import type { Carrying } from "../domain/ready";
import type { Animal, Breeding } from "../domain/types";
import { animalName } from "../domain/words";
import { EASE } from "./animal-lines";

const link = "inline-flex min-h-11 items-center font-bold underline long-text";
function Mother({ animal }: { animal: Animal | undefined }) {
  return animal ? <Link href={`/stock/${animal.id}?tab=family`} className={link}>{animalName(animal)}</Link> : <span className="font-bold">An animal not on your list</span>;
}

function sireWords(row: Breeding | null, animals: Map<string, Animal>) {
  const own = row?.sire_id ? animals.get(row.sire_id) : undefined;
  const name = own ? animalName(own) : row?.sire_name;
  return name ? `Sire: ${name}` : null;
}

// Mothers due in one window.
export function BirthsDue({ title, rows, animals, today }: { title: string; rows: Carrying[]; animals: Map<string, Animal>; today: string }) {
  if (!rows.length) return null;
  return (
    <section className="mb-6">
      <h2 className="mb-2 text-[19px]">{`${title} (${rows.length})`}</h2>
      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {rows.map((c) => (
          <li key={c.stockId}>
            <Card className="h-full">
              <Mother animal={animals.get(c.stockId)} />
              <p>{c.due ? `${longDate(c.due)} · ${dueWords(c.due, today)}` : "No due day"}</p>
              <p className="text-[14.5px] text-muted">{[c.checked ? "Checked and carrying" : "Not checked yet", sireWords(c.sire, animals)].filter(Boolean).join(" · ")}</p>
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}

// Births and losses written down in the last year.
export function BirthsPast({ rows, animals }: { rows: Breeding[]; animals: Map<string, Animal> }) {
  const born = rows.filter((r) => r.step === "birth").length, lost = rows.length - born;
  return (
    <section>
      <h2 className="mb-2 text-[19px]">Last 12 months</h2>
      {rows.length === 0 ? <p className="text-muted">No births or losses are written down in the last 12 months.</p> : (
        <Card>
          <p className="num mb-2 font-semibold">{`${born} born, ${lost} lost, from your records`}</p>
          <ul className="grid gap-2">
            {rows.map((r) => {
              const calf = r.calf_id ? animals.get(r.calf_id) : undefined;
              return (
                <li key={r.id} className="border-t border-line pt-2">
                  <Mother animal={animals.get(r.stock_id)} />
                  <p>{[longDate(r.on_date), r.step === "birth" ? "Born" : "Lost", r.ease && (EASE[r.ease as keyof typeof EASE] ?? r.ease)].filter(Boolean).join(" · ")}</p>
                  {calf && <p><Link href={`/stock/${calf.id}`} className={link}>{`Young: ${animalName(calf)}`}</Link></p>}
                  {r.notes && <p className="text-[14.5px] text-muted long-text">{r.notes}</p>}
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </section>
  );
}
