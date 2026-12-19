"use server";
import { revalidatePath } from "next/cache";
import { checkEndpoint } from "@core/net";
import { getMe, supabaseServer } from "@core/supabase/server";
import { ownKeyForm } from "../domain/own-key-form";
import { sealKey } from "../domain/seal";

export type SaveState = { error?: string; saved?: boolean; last4?: string };
const LAST = -4;

// Settings > AI: save the member's own AI key. Checked (Zod + SSRF), sealed on the server, stored write-only.
export async function saveOwnKey(_: SaveState, form: FormData): Promise<SaveState> {
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  const caps = {
    supports_tools: form.get("supports_tools") === "on", supports_vision: form.get("supports_vision") === "on",
    supports_json: form.get("supports_json") === "on", max_context: Number(form.get("max_context")),
  };
  const parsed = ownKeyForm.safeParse({
    kind: form.get("kind"), base_url: form.get("base_url") ?? "", model: form.get("model"), api_key: form.get("api_key"), caps,
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  const f = parsed.data;
  if (f.base_url) {
    const ok = await checkEndpoint(f.base_url);
    if (!ok.ok) return { error: ok.reason };
  }
  let sealed: string;
  try { sealed = sealKey(f.api_key); } catch { return { error: "Your own AI key can't be saved yet. Support has been told." }; }
  const sb = await supabaseServer();
  const { error } = await sb.rpc("byok_save", {
    p_kind: f.kind, p_base_url: f.base_url, p_model: f.model, p_caps: f.caps, p_sealed_key: sealed, p_last4: f.api_key.slice(LAST),
  });
  if (error) return { error: "Your key didn't save. Try again in a minute." };
  revalidatePath("/settings");
  return { saved: true, last4: f.api_key.slice(LAST) };
}
