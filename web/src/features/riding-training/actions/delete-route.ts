"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db, savedError } from "@core/data/db";
import { str, uuidOrNull } from "../data/action-shared";
import { ID_CHARS } from "../config/limits";

export async function deleteRouteAction(f: FormData): Promise<void> {
  const { sb, userId } = await db();
  const id = uuidOrNull(str(f, "routeId", ID_CHARS));
  if (!userId || !id) return;
  const { error } = await sb.from("ride_routes").delete().eq("id", id).eq("user_id", userId);
  if (error) { savedError(error, "deleteRoute"); return; }
  revalidatePath("/ride/routes");
  redirect("/ride/routes");
}
