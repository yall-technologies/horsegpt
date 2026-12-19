"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@core/supabase/server";
import { clearSearches } from "./explore-data";

// Clear my recent searches (W35).
export async function clearSearchesAction() {
  if (!(await getMe())) return;
  await clearSearches();
  revalidatePath("/explore");
}
