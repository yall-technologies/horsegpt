import "server-only";
import { listBreedings, type BreedingStatus } from "@/lib/data/breeding";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";

export type MareCheck = { breedingId: string; horseId: string; name: string; status: BreedingStatus; checkedOn: string | null };

/** The mares among these horses that are bred, in foal or checked today, one breeding each, from last season to the next. */
export async function mareChecks(horses: { id: string; name: string }[]): Promise<MareCheck[]> {
  const [breedings, tz] = await Promise.all([listBreedings(), getTz()]);
  const today = todayIn(tz), year = Number(today.slice(0, "YYYY".length));
  const live = breedings.rows.filter((b) => b.season_year >= year - 1 && b.season_year <= year + 1 && (b.status === "bred" || b.status === "in_foal" || b.checked_on === today));
  return horses.flatMap((h) => {
    // With an embryo transfer the recipient carries the foal, so she is the one to check. Newest season comes first.
    const b = live.find((x) => (x.recipient_animal_id ?? x.mare_animal_id) === h.id);
    return b ? [{ breedingId: b.id, horseId: h.id, name: h.name, status: b.status, checkedOn: b.checked_on }] : [];
  });
}
