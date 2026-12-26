import "server-only";
import type { Metadata } from "next";
import Link from "next/link";
import { brandOptions } from "@features/brandbook/server";
import { Card } from "@core/ui/card";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { stockBarns } from "../data/barns";
import { stockLists, stockNumbers } from "../data/rules";
import { allAnimals, allHerds, herdMembers } from "../data/stock";
import { headIn } from "../domain/counts";
import { animalName, byTag } from "../domain/words";
import { AnimalForm } from "./animal-form";

export const newAnimalMetadata: Metadata = { title: "Add an animal" };

/** The /stock/new screen. */
export async function NewAnimalPage() {
  const [{ lists }, numbers, barns, animals, herds, members, brands] = await Promise.all([stockLists(), stockNumbers(), stockBarns(), allAnimals(), allHerds(), herdMembers(), brandOptions()]);
  const head = headIn(herds.rows, members.rows, animals.rows);
  return (
    <>
      <p className="mb-2"><Link href="/stock" className="inline-flex min-h-11 items-center underline">Back to cattle and stock</Link></p>
      <PageHeader title="Add an animal" sub="Cattle, goats, dogs, cats, chickens or any other animal. Only the tag is needed; add the rest later." />
      {animals.failed || herds.failed || members.failed ? <ErrorState title="Your stock can't be read right now" body="Nothing is lost. Try again in a minute." /> : (
        <Card>
          <AnimalForm lists={lists} barns={barns.filter((b) => b.edit)} brands={brands} maxRuns={numbers.stock_max_runs}
            herds={herds.rows.filter((h) => !h.archived_at).map((h) => ({ id: h.id, name: h.name, head: head.get(h.id) ?? 0 }))}
            parents={[...animals.rows].sort(byTag).map((a) => ({ id: a.id, label: animalName(a) }))} />
        </Card>
      )}
    </>
  );
}
