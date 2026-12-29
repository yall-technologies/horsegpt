"use server";
import { revokeShare } from "@/lib/data/care-share";
import { showAgain } from "../services/show-again";
import type { ActionResult } from "../domain/result";

export async function endLinkAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  const ended = await revokeShare(String(f.get("path") ?? ""));
  if (!ended) return { ok: false, message: "The link couldn't be taken back. Check your signal and try again." };
  await showAgain(String(f.get("horse") ?? ""));
  return { ok: true, message: "Taken back. The link doesn't work any more." };
}
