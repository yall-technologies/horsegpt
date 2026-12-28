// Details: status, its facts or the form to change them, herds, ads and removing it.
import Link from "next/link";
import { brandOptions } from "../data/brands";
import { ButtonLink } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { readLiveFlag } from "@core/policy/live-flag";
import { deleteAnimalAction } from "../actions/delete-animal";
import { soldWords, stockLists, stockNumbers } from "../data/rules";
import type { Rights } from "../data/barns";
import { allAnimals, allHerds, type AnimalFile } from "../data/stock";
import { heldOf } from "../domain/hold";
import type { Animal, StockBarn } from "../domain/types";
import { animalName, byTag, isHere, statusOf } from "../domain/words";
import { AnimalFacts } from "./animal-facts";
import { AnimalForm } from "./animal-form";
import { AnimalHerds } from "./animal-herds";
import { StatusForm } from "./status-form";
import { StockForm } from "./stock-form";

export async function AnimalDetailsTab({ animal, file, today, rights, barns }: { animal: Animal; file: AnimalFile; today: string; rights: Rights; barns: StockBarn[] }) {
  const [herds, { lists }, numbers, all, brands, toMarket, sells] = await Promise.all([allHerds(), stockLists(), stockNumbers(), allAnimals(), brandOptions(), readLiveFlag("stock_to_market"), soldWords()]);
  const parents = all.rows.filter((a) => a.owner_id === animal.owner_id && a.id !== animal.id).sort(byTag).map((a) => ({ id: a.id, label: animalName(a) }));
  return (
    <div className="grid gap-5">
      {rights.edit ? (
        <>
          <Card><h2 className="mb-3 text-[17px]">Status</h2><StatusForm target={{ ids: [animal.id] }} today={today} statuses={lists.status} sells={sells} current={statusOf(animal)} since={animal.status_on} money={rights.money} held={isHere(animal) ? heldOf([animal], file.care, today) : []} unshared={rights.health ? 0 : 1} /></Card>
          <Card><h2 className="mb-3 text-[17px]">Details</h2><AnimalForm animal={animal} lists={lists} barns={barns} herds={[]} parents={parents} brands={brands} maxRuns={numbers.stock_max_runs} own={rights.mine} /></Card>
        </>
      ) : <AnimalFacts animal={animal} />}
      <AnimalHerds animal={animal} herds={herds.rows} failed={herds.failed} herdIds={file.herdIds} edit={rights.edit} />
      {toMarket && rights.mine && isHere(animal) && <p><ButtonLink href={`/stock/sell?ids=${animal.id}`}>Sell on the Marketplace</ButtonLink></p>}
      {file.ads.length > 0 && (
        <section aria-labelledby="ads-h" className="grid gap-2">
          <h2 id="ads-h" className="text-[17px]">Ads</h2>
          <ul>{file.ads.map((a) => <li key={a.listing_id}><Link href={`/market/${a.listing_id}`} className="inline-flex min-h-11 items-center underline long-text">{a.title}</Link> <span className="text-muted">({a.status})</span></li>)}</ul>
        </section>
      )}
      {rights.mine && (
        <div className="grid gap-2">
          <p className="text-muted">Deleting an animal deletes its records too. This can&apos;t be undone.</p>
          <StockForm action={deleteAnimalAction} hidden={{ id: animal.id }} variant="danger" icon="trash" submit="Delete this animal" confirm="Yes, delete it" />
        </div>
      )}
    </div>
  );
}
