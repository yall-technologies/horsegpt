import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { Decisions, Extraction, Proposal } from "../domain/extract-core";
import { uploadRowIds } from "./upload-row-ids";
import { FILE } from "../config/limits";

// Keeps the member's own review with their files: what they typed, and what the app read and asked, so the review can be reopened
// from Uploads. Too large to keep (over 18 KB) is left out; the phone still has it.
export async function saveReview(batchId: string, review: { note?: string | null; proposal?: Proposal; extractions?: Extraction[]; decisions?: Decisions; status?: "saved" | "nothing_saved" }): Promise<void> {
  const ids = await uploadRowIds(batchId);
  if (!ids.length) return;
  // The database keeps at most ~20 KB per review (stored size, which runs larger than the text). Keep the most useful part that fits:
  // everything, then without the raw reads (the review reopens from the proposal alone), then only the answers and note.
  const { proposal, extractions, ...rest } = review;
  const tries: Record<string, unknown>[] = [{ ...rest, proposal, extractions }, { ...rest, proposal }, rest]
    .filter((b) => Buffer.byteLength(JSON.stringify(b)) <= FILE.reviewBlockMaxBytes);
  if (!tries.length) tries.push(rest);
  const sb = await supabaseServer();
  for (const id of ids) {
    for (const [i, body] of tries.entries()) {
      const { error } = await sb.rpc("upload_set_review", { p_upload: id, p_review: body });
      if (!error) break;
      if (!/HG_BAD_REVIEW/.test(error.message) || i === tries.length - 1) { console.error("[uploads] upload_set_review:", error.message); break; }
    }
  }
}
