"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

export type SaveFormatResult = { ok: boolean; error?: string };

export async function saveFormatAction(form: FormData): Promise<SaveFormatResult> {
  const me = await getMe();
  if (!me?.isAdmin) return { ok: false, error: "Admin access required." };
  const code = String(form.get("code") ?? "").trim();
  const label = String(form.get("label") ?? "").trim();
  const rawKeys = String(form.get("keys") ?? "").trim();
  if (!code || !label) return { ok: false, error: "Enter both a code key and label." };
  const sb = await supabaseServer();
  const parsedKeys = rawKeys
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  let formatJson: Record<string, unknown> = parsedKeys.length ? { keys: parsedKeys } : {};
  if (!parsedKeys.length) {
    const existing = await sb
      .from("papertrail_formats")
      .select("format_json")
      .eq("code_key", code)
      .maybeSingle();
    if (existing.error) return { ok: false, error: existing.error.message };
    if (existing.data?.format_json && typeof existing.data.format_json === "object") {
      formatJson = existing.data.format_json as Record<string, unknown>;
    }
  }
  const { error } = await sb.rpc("papertrail_save_format", {
    p_code: code,
    p_label: label,
    p_json: formatJson,
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/papers");
  return { ok: true };
}
