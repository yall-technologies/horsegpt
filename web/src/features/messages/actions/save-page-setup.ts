"use server";
import { revalidatePath } from "next/cache";
import type { FormResult } from "../domain/form-result";
import { ask } from "../services/ask";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

const done = (r: { ok: boolean; error?: string }, said: string): FormResult => (r.ok ? { said } : { error: r.error });

const fresh = () => revalidatePath("/messages", "layout");

export async function savePageSetup(_: FormResult, f: FormData): Promise<FormResult> {
  const r = await ask("page_reply_setup_save", { p_page: text(f, "page"), p_hello: text(f, "hello"), p_away_on: f.get("away_on") === "on", p_away: text(f, "away") }, "That didn't save. Try again.");
  fresh();
  return done(r, "Saved.");
}
