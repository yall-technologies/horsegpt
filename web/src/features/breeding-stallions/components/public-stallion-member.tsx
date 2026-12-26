import { photoLinks } from "@/lib/data/horse-photos";
import type { FoundStallion } from "../services/find-stallions";
import { loadStallionExtras } from "../services/load-stallion-page";
import { PublicStallionActions } from "./public-stallion-actions";
import { PublicStallionSeasons } from "./public-stallion-seasons";
import { PublicStallionStud } from "./public-stallion-stud";
import { PublicStallionTerms } from "./public-stallion-terms";

/** Everything about a stallion that a member stands. */
export async function PublicStallionMember({ m }: { m: FoundStallion }) {
  const [extras, photos] = await Promise.all([loadStallionExtras(m.animal_id), photoLinks([m.photo])]);
  return (
    <>
      <PublicStallionActions m={m} extras={extras} />
      <PublicStallionStud m={m} photo={m.photo ? photos.get(m.photo) ?? null : null} about={extras.details?.about ?? null} />
      <PublicStallionSeasons extras={extras} />
      <PublicStallionTerms details={extras.details} failed={extras.detailsState === "error"} cutoffHour={extras.cutoffHour} programs={(m.incentives ?? []).filter(Boolean)} />
    </>
  );
}
