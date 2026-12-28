"use server";
import { revalidatePath } from "next/cache";
import { db, savedError } from "@core/data/db";
import { str, uuidOrNull } from "../data/action-shared";
import { rideSwitchOn } from "../data/load-rules";
import { ID_CHARS } from "../config/limits";

export async function deleteReportAction(f: FormData): Promise<void> {
  const { sb, userId } = await db();
  const id = uuidOrNull(str(f, "reportId", ID_CHARS));
  if (!userId || !id || !(await rideSwitchOn("trailReports"))) return;
  const { error } = await sb.from("trail_reports").delete().eq("id", id).eq("user_id", userId);
  if (error) savedError(error, "deleteReport");
  revalidatePath("/ride/trails");
  revalidatePath("/ride/routes");
}
