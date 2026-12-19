"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { listHorses } from "@/lib/data/care";
import type { CameraKind } from "../domain/connect-data-shared";
import { addCamera } from "../services/add-camera";
import { myBarns } from "../services/my-barns";
import { FormResult, str } from "../domain/connect-actions-shared";
import { FIELD } from "../config/limits";

const isId = (s: string) => /^[0-9a-f-]{36}$/i.test(s);


// ---- cameras ----
const KINDS: CameraKind[] = ["hls", "mjpeg", "image", "page"];

export async function addCameraAction(_: FormResult, f: FormData): Promise<FormResult> {
  const name = str(f, "name", FIELD.name);
  const url = str(f, "url", 500);
  let kind = str(f, "kind", FIELD.tiny) as CameraKind;
  const barnId = str(f, "barn", FIELD.id) || null;
  const animalId = str(f, "horse", FIELD.id) || null;
  if (!name) return { ok: false, message: "Give the camera a name, for example 'Foaling stall'." };
  if (!/^https:\/\/[^ ]{3,500}$/.test(url)) return { ok: false, message: "The camera link has to start with https:// (secure links only)." };
  if (!KINDS.includes(kind)) kind = /\.m3u8(\?|$)/i.test(url) ? "hls" : "page";
  if (barnId && (!isId(barnId) || !(await myBarns()).some((b) => b.id === barnId))) return { ok: false, message: "Pick one of your barns, or none." };
  if (animalId && (!isId(animalId) || !(await listHorses()).rows.some((h) => h.id === animalId))) return { ok: false, message: "That horse isn't on your list." };
  const r = await addCamera({ name, streamUrl: url, kind, barnId, animalId });
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/connect/cameras");
  redirect(`/connect/cameras/${r.id}?new=1`);
}
