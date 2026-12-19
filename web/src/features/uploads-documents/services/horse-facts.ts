import "server-only";
import { AppHorse } from "../domain/app-records-shared";

export function horseFacts(a: AppHorse, farm?: string | null) {
  return {
    registered_name: a.name, barn_name: a.barn_name ?? undefined, breed: a.breed ?? undefined, sex: a.sex ?? undefined, color: a.color ?? undefined,
    foaled: a.foal_year ?? undefined, sire: a.sire ?? undefined, dam: a.dam ?? undefined, farm: farm ?? undefined,
  };
}
