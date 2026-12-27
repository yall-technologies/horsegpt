import type { HaulRecord } from "../data/reviews";

export function haulRecordWords(r?: HaulRecord): string {
  const hauls = r?.hauls ? `${r.hauls} ${r.hauls === 1 ? "haul" : "hauls"} done here` : "No hauls done here yet";
  return r?.stars ? `${r.stars} ${Number(r.stars) === 1 ? "star" : "stars"} from ${r.reviews} ${r.reviews === 1 ? "review" : "reviews"}, ${hauls.toLowerCase()}` : hauls;
}
