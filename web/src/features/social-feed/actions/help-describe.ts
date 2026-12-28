"use server";
import type { Help } from "../domain/help";
import { describePhoto } from "../services/describe-photo";

export async function helpDescribe(form: FormData): Promise<Help> {
  const photo = form.get("photo");
  return photo instanceof File ? describePhoto(photo) : { ok: false, error: "Add a photo first." };
}
