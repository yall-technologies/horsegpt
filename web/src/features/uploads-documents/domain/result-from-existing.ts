import { ExistingResult, ResultRow } from "./extract-core-shared";
import { money } from "./money";

export function resultFromExisting(r: ExistingResult): ResultRow {
  return {
    id: r.id, date: r.date, event: r.event, city: r.place_name ?? null, producer: r.producer ?? null, className: r.class_name ?? null,
    place: r.place, money: r.money, rider: r.rider, time: r.time ?? null, division: r.division ?? null,
    source: { kind: "registry", label: r.source || "Registry data" }, status: "official",
  };
}
