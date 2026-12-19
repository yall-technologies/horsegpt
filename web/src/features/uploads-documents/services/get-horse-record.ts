import "server-only";
import type { HorseRecordData } from "../domain/extract-core";
import { Result, ok } from "../domain/uploads-data-shared";

export type HorseRecordRow = { id: string; name: string; data: HorseRecordData; upload_id: string | null; created_at: string };

// The backend keeps no assembled record page (the horse, its facts and runs live in their own tables), so there is
// nothing to show here: /records/[id] sends the member to the horse page instead.
export async function getHorseRecord(id: string): Promise<Result<HorseRecordRow | null>> {
  void id;
  return ok(null);
}
