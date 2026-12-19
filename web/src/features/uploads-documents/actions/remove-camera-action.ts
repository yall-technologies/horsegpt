"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { removeCamera } from "../services/remove-camera";
import { str } from "../domain/connect-actions-shared";
import { FIELD } from "../config/limits";

export async function removeCameraAction(f: FormData): Promise<void> {
  await removeCamera(str(f, "id", FIELD.id));
  revalidatePath("/connect/cameras");
  redirect("/connect/cameras");
}
