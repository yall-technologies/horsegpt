"use server";
import { revalidatePath } from "next/cache";
import { deleteRun } from "../data/runs";
import { idIn, type ToolResult } from "../domain/form";

const no = (message: string) => ({ ok: false as const, message });

export async function deleteRunAction(_: ToolResult, f: FormData): Promise<ToolResult> {
  const id = idIn(f);
  if (!id) return no("That run isn't on your list.");
  const r = await deleteRun(id);
  revalidatePath("/tools/runs", "layout");
  return r.ok ? { ok: true, message: "Run deleted." } : no(r.error);
}
