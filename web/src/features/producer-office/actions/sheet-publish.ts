"use server";
import { id, isUuid, on, said, text, LOST, type OfficeResult } from "../domain/form";
import { isFlagged } from "../domain/sheet-words";
import { change } from "../data/call";
import { oneSheet, sheetRows } from "../data/sheet-read";
import { after } from "../services/after";

const MIN_NAME = 2;

export async function publishSheet(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const upload = id(f, "upload");
  if (!upload) return said(false, LOST);
  const { sheet, mine, canRun } = await oneSheet(upload);
  if (!sheet || !isUuid(sheet.event_id)) return said(false, LOST);
  if (!canRun) return said(false, "Only this event's office can do that.");
  const rows = await sheetRows(upload);
  if (rows.failed) return said(false, "The sheet couldn't be read. Try again.");
  if (!rows.rows.length) return said(false, "This sheet has no rows.");
  if (rows.rows.some(isFlagged)) return said(false, "Fix or remove the rows with problems first.");

  const done = (r: Awaited<ReturnType<typeof change>>) => after(r, "The results are published.", sheet.event_id, "/producer/sheets", `/producer/sheets/${upload}`);
  if (sheet.status === "confirmed") return done(await change("publish_upload", { p_upload: upload }));
  if (sheet.status !== "uploaded") return said(false, "This sheet can't be published now. Refresh the page.");
  if (sheet.rights_confirmed_at) return done(await change("upload_ready", { p_upload: upload, p_publish_now: true }));
  if (!mine) return said(false, "The person who added this sheet has to sign and publish it.");
  const name = text(f, "name");
  if (!on(f, "agree") || name.length < MIN_NAME) return said(false, "Tick the box and type your name to sign.");
  return done(await change("timing_upload_publish", { p_upload: upload, p_name: name }));
}
