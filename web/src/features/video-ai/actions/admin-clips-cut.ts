"use server";
import { revalidatePath } from "next/cache";
import { adminGate } from "../services/admin-gate";
import { runWrite, type Written } from "../services/run-write";
import { parseDrawOrder } from "../domain/draw-order";
import { UUID, str } from "../domain/form";

/** Cuts an event's video into clips from a pasted draw order. The list is read again here. */
export async function cutClipsAction(f: FormData): Promise<Written<number>> {
  const gate = await adminGate(f);
  if (!gate.ok) return gate;
  const source = str(f, "source");
  if (!UUID.test(source)) return { ok: false, error: "Pick the event first." };
  const { rows, errors } = parseDrawOrder(String(f.get("list") ?? ""));
  if (errors.length || !rows.length) return { ok: false, error: "Fix the list first, then look it over again." };
  const r = await runWrite<number>("admin_video_clips_cut", { p_source: source, p_rows: rows, p_reason: gate.reason });
  if (r.ok) revalidatePath("/admin/video");
  return r;
}
