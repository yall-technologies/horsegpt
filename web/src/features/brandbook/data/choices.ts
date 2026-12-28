import "server-only";
import { listHorses } from "@/lib/data/care";
import { liveNumbers, liveText } from "@core/policy/live";
import { splitPairs, splitWords, type PickAnimal } from "@features/cattle-stock";
import { allAnimals, stockBarns } from "@features/cattle-stock/server";

const HORSE = "Horse";
/** Everything the brand forms offer: the lists Admin keeps, the member's barns, stock and horses. */
export async function brandChoices() {
  const [kinds, places, reasons, offices, { brand_renew_notice_days: notice }, barns, stock, horses] = await Promise.all([
    liveText("stock_kinds"), liveText("brand_places"), liveText("brand_reasons"), liveText("brand_state_offices"), liveNumbers(["brand_renew_notice_days"]), stockBarns(), allAnimals(), listHorses(),
  ]);
  return {
    species: [HORSE, ...splitWords(kinds).filter((k) => k !== HORSE)], places: splitWords(places), reasons: splitWords(reasons), offices: new Map(splitPairs(offices)), notice, barns, stock: stock.rows,
    horses: horses.rows.map((h): PickAnimal => ({ id: h.id, tag: h.barnName?.trim() || h.name, line: h.barnName?.trim() && h.barnName.trim() !== h.name ? h.name : "" })), failed: stock.failed || horses.failed,
  };
}
export type BrandChoices = Awaited<ReturnType<typeof brandChoices>>;
