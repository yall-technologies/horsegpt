import "server-only";
import { db, loaded, type Loaded } from "@core/data/db";
import { CAM_COLS, CamRow, Camera, toCam } from "../domain/connect-data-shared";

export async function listCameras(): Promise<Loaded<Camera>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("barn_cameras").select(CAM_COLS).order("name").limit(100);
  const out = loaded((data ?? []) as CamRow[], error, "listCameras");
  return { rows: out.rows.map((r) => toCam(r, userId)), failed: out.failed };
}
