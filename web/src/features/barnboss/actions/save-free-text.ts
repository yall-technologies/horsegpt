"use server";
import { saidError } from "@core/data/said-error";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { normalizeFreeText, type TaxonKind } from "../domain/taxonomy";
import { LIST } from "../config/limits";

const ALLOWED_KINDS = new Set<TaxonKind>(["feed", "breed", "discipline", "goal"]);

export async function saveFreeTextAction(form: FormData): Promise<{ ok: boolean; error?: string }> {
  const me = await getMe();
  if (!me) return { ok: false, error: "Sign in first" };
  const raw = String(form.get("raw") ?? "").trim();
  const rawKind = String(form.get("kind") ?? "feed").trim().toLowerCase() as TaxonKind;
  if (!raw || !ALLOWED_KINDS.has(rawKind)) {
    return { ok: false, error: "Choose a category and enter words to save." };
  }
  const sb = await supabaseServer();
  const aliasesRes = await sb
    .from("taxonomy_aliases")
    .select("raw_label, canonical_label, kind")
    .limit(LIST.rows);
  if (aliasesRes.error) return { ok: false, error: saidError(aliasesRes.error) };
  const aliases = ((aliasesRes.data ?? []) as { raw_label: string; canonical_label: string; kind: string }[])
    .filter((row): row is { raw_label: string; canonical_label: string; kind: TaxonKind } =>
      ALLOWED_KINDS.has(row.kind as TaxonKind),
    )
    .map((row) => ({
      raw: row.raw_label,
      canonical: row.canonical_label,
      kind: row.kind,
    }));
  const canonical = normalizeFreeText(raw, aliases, rawKind);
  const { error } = await sb.from("barnboss_free_text").insert({
    owner_id: me.userId,
    kind: rawKind,
    raw_label: raw,
    canonical_label: canonical,
    status: "normalized",
  });
  if (error) return { ok: false, error: saidError(error) };
  revalidatePath("/barn");
  return { ok: true };
}
