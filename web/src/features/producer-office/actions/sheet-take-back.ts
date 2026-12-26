"use server";
import { id, on, said, text, TEXT, LOST, type OfficeResult } from "../domain/form";
import { change } from "../data/call";
import { oneSheet } from "../data/sheet-read";
import { after } from "../services/after";

export async function takeBackSheet(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const upload = id(f, "upload");
  if (!upload) return said(false, LOST);
  const reason = text(f, "reason", TEXT.long);
  if (!reason) return said(false, "Say why you're taking it back.");
  if (!on(f, "sure")) return said(false, "Tick the box to confirm.");
  const { sheet } = await oneSheet(upload);
  if (!sheet) return said(false, LOST);
  return after(await change("revoke_results", { p_upload: upload, p_reason: reason }),
    "Taken back. These results are hidden. The sheet stays on file.", sheet.event_id, "/producer/sheets", `/producer/sheets/${upload}`);
}
