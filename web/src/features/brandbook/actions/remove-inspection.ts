"use server";
import { revalidatePath } from "next/cache";
import { id, say, type FormResult } from "@features/cattle-stock";
import { change } from "@features/cattle-stock/server";
import { recordFilesFor } from "@features/uploads-documents/server";
import { dropPapers } from "../data/papers";

export async function removeInspectionAction(_: FormResult, f: FormData): Promise<FormResult> {
  const inspection = id(f, "id");
  if (!inspection) return say(false, "That inspection isn't there any more.");
  const papers = (await recordFilesFor("other", [inspection])).get(inspection) ?? [];
  const r = await change("brand_inspection_remove", { p_id: inspection });
  if (!r.ok) return say(false, r.error);
  await dropPapers(papers.map((p) => p.file_path));
  revalidatePath("/brands", "layout");
  return say(true, papers.length ? "Inspection and its papers deleted." : "Inspection deleted.");
}
