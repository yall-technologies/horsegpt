"use server";
import { send, told } from "@core/desk/call";
import { id } from "@core/desk/form";
import { STALE, wrong, type DeskResult } from "@core/desk/result";
import { CRM_WORDS } from "../domain/words";

export async function mergePeople(_: DeskResult, f: FormData): Promise<DeskResult> {
  const keep = id(f, "person"), gone = id(f, "other");
  if (!keep) return STALE;
  if (!gone) return wrong("Pick the other person.");
  return told(await send("crm_merge", { p_keep: keep, p_gone: gone }, CRM_WORDS), "The two are one now.", "/crm");
}
