import "server-only";
import { readSnapshot, snapshotHtml } from "@/lib/care-share";
import type { supabaseService } from "@core/supabase/service";
import { BROKEN, gone, page, type Door } from "../domain/link-answer";
import { filesHtml, noteHtml, type VisitorNote } from "../domain/link-page";

/** The frozen report as a page, with its photos and papers, and a box for a note back when the owner asked for one. */
export async function showReport(svc: NonNullable<ReturnType<typeof supabaseService>>, path: string, door: Door, problem = "", typed?: VisitorNote) {
  const { data, error } = await svc.storage.from("records").download(path);
  if (error || !data) return gone("This link was taken back by its owner.");
  const snap = readSnapshot(await data.text());
  if (!snap) return gone("This report can't be shown.", BROKEN);
  return page(snapshotHtml(snap, filesHtml((snap.meta.files ?? []).slice(0, door.files?.length ?? 0)) + (door.notes ? noteHtml(problem, typed) : "")));
}
