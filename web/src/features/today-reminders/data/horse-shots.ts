import "server-only";
import { db, loaded } from "@core/data/db";
import { horsesWithShots, shotsOf, type Shots } from "../domain/horse-shots";
import { ID_BATCH } from "./calendar-types";

const PAGE = 1000;

/** Which of these horses have a shot on file that the member can see. */
export async function shotsOnFile(horses: string[]): Promise<Map<string, Shots>> {
  const { sb, userId } = await db();
  const batches = Array.from({ length: Math.ceil(horses.length / ID_BATCH) }, (_, i) => horses.slice(i * ID_BATCH, (i + 1) * ID_BATCH));
  const answers = await Promise.all(batches.map(async (batch) => {
    const [withShots, own] = await Promise.all([
      horsesWithShots(batch, async (ids) => {
        const { data, error } = await sb.from("care_records").select("animal_id").eq("kind", "vaccine").in("animal_id", ids).limit(PAGE);
        const { rows } = loaded(data as { animal_id: string }[] | null, error, "shotsOnFile");
        return { ids: rows.map((r) => r.animal_id), full: rows.length >= PAGE, failed: Boolean(error) };
      }),
      sb.from("animals").select("id").eq("owner_id", userId ?? "").in("id", batch),
    ]);
    const mine = own.error ? null : new Set((own.data as { id: string }[]).map((r) => r.id));
    return batch.map((id): [string, Shots] => [id, shotsOf(id, withShots, mine)]);
  }));
  return new Map(answers.flat());
}
