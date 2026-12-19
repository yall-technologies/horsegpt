import "server-only";
import { db, savedError, type Saved } from "@core/data/db";
import { CameraKind } from "../domain/connect-data-shared";

export async function addCamera(c: { name: string; streamUrl: string; kind: CameraKind; barnId: string | null; animalId: string | null }): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("barn_cameras").insert({
    created_by: userId, name: c.name, stream_url: c.streamUrl, kind: c.kind, barn_id: c.barnId, animal_id: c.animalId,
  }).select("id").single();
  if (error || !data) return savedError(error, "addCamera");
  return { ok: true, id: (data as { id: string }).id };
}
