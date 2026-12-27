"use server";
import { revalidatePath } from "next/cache";
import type { FormResult } from "../domain/form-result";
import { ask } from "../services/ask";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

const done = (r: { ok: boolean; error?: string }, said: string): FormResult => (r.ok ? { said } : { error: r.error });

const fresh = () => revalidatePath("/messages", "layout");

export async function sendPageUpdate(_: FormResult, f: FormData): Promise<FormResult> {
  const r = await ask("page_update_send", { p_page: text(f, "page"), p_body: text(f, "body") });
  fresh();
  return done(r, "Sent to your followers.");
}
