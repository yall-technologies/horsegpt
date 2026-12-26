import "server-only";
import { animalLine, byTag, isHere } from "@features/cattle-stock";
import type { InspectionChoices } from "../components/inspection-form";
import type { BrandChoices } from "../data/choices";
import type { Brand, Inspection } from "../domain/types";

/** What an inspection form offers. Sold stock stays on the list, since many are inspected because they sold. */
export function inspectionChoices(c: BrandChoices, brands: Brand[], on: Inspection[], today: string): InspectionChoices {
  const named = new Set(on.flatMap((i) => i.animals.flatMap((a) => a.stock_id ?? [])));
  const stock = c.stock.filter((a) => isHere(a) || a.status === "sold" || named.has(a.id)).sort(byTag).map((a) => ({ id: a.id, tag: a.tag, line: animalLine(a, today) }));
  return { brands: brands.map((b) => ({ id: b.id, label: b.brand_label })), reasons: c.reasons, stock, horses: c.horses, today };
}
