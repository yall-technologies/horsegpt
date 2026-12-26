"use server";
import { getPost } from "@/lib/data/social";
import { isUuid } from "@/lib/social-core";
import type { ActionResult } from "@/components/community/action-form";
import { listComments } from "../data/comments";
import { field, STALE } from "../data/form";
import { HELP_LANGUAGES } from "../domain/help";
import { askHelp } from "../services/ask-help";

const COMMENTS = 200;

/** Translates a post, or sums up its comments. It reads only what this member can see. */
export async function helpRead(_: ActionResult, form: FormData): Promise<ActionResult> {
  const id = field(form, "post"), language = HELP_LANGUAGES.find((l) => l === field(form, "language"));
  if (!isUuid(id)) return STALE;
  const summary = field(form, "what") === "summary";
  const words = summary ? (await listComments(id, "top", COMMENTS)).rows.flatMap((c) => [c.body, ...c.replies.map((r) => r.body)]).join("\n") : (await getPost(id)).rows[0]?.body ?? "";
  if (!words) return STALE;
  const r = await askHelp(summary ? "summary" : "translate", words, { language });
  return r.ok ? { ok: true, message: r.text } : { ok: false, message: r.error };
}
