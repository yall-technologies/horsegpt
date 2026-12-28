import "server-only";
import { animalName } from "@features/cattle-stock";
import { rightsTo } from "@features/cattle-stock/server";
import type { BrandChoices } from "../data/choices";
import { papersFor } from "../data/papers";
import type { Inspection } from "../domain/types";
import type { InspectionRow } from "../components/inspection-list";

/** Inspections ready to show: who may change each, its papers, and the animals on it by name. */
export async function inspectionRows(list: Inspection[], choices: BrandChoices): Promise<InspectionRow[]> {
  const papers = await papersFor(list.map((i) => i.id));
  const stock = new Map(choices.stock.map((a) => [a.id, animalName(a)])), horses = new Map(choices.horses.map((h) => [h.id, h.tag]));
  return Promise.all(list.map(async (row) => {
    const animals = row.animals.flatMap((a) => {
      const tag = a.stock_id && stock.get(a.stock_id), horse = a.animal_id && horses.get(a.animal_id);
      return tag ? [{ href: `/stock/${a.stock_id}`, label: tag }] : horse ? [{ href: `/horses/${a.animal_id}`, label: horse }] : [];
    });
    return { row, edit: (await rightsTo(row, choices.barns)).edit, papers: papers.get(row.id) ?? [], animals, hidden: row.animals.length - animals.length };
  }));
}
