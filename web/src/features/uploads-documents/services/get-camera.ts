import "server-only";
import { db } from "@core/data/db";
import { CAM_COLS, CamRow, Camera, isId, toCam } from "../domain/connect-data-shared";

export async function getCamera(id: string): Promise<Camera | null> {
  if (!isId(id)) return null;
  const { sb, userId } = await db();
  const { data } = await sb.from("barn_cameras").select(CAM_COLS).eq("id", id).maybeSingle();
  return data ? toCam(data as CamRow, userId) : null;
}
