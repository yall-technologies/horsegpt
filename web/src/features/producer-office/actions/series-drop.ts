"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { change } from "../data/call";
import { id, LOST, said, type OfficeResult } from "../domain/form";

export async function seriesDropAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const series = id(f, "series");
  if (!series) return said(false, LOST);
  const r = await change("series_drop", { p_id: series });
  if (!r.ok) return said(false, r.error);
  revalidatePath("/producer/series");
  redirect("/producer/series");
}
