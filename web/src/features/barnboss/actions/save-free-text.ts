"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { normalizeFreeText } from "../domain/taxonomy";
import { LIST } from "../config/limits";

export async function saveFreeTextAction(form: FormData) {
  const me = await getMe();
  if (!me) return;
  const raw = String(form.get("raw") ?? "").trim();
  if (!raw) return;
  const sb = await supabaseServer();
  const { data } = await sb.from("taxonomy_aliases").select("raw_label, canonical_label, kind").limit(LIST.rows);
  const aliases = ((data ?? []) as { raw_label: string; canonical_label: string; kind: string }[])
    .filter((row) => row.kind === "breed" || row.kind === "discipline")
    .map((row) => ({
      raw: row.raw_label,
      canonical: row.canonical_label,
      kind: (row.kind === "discipline" ? "discipline" : "breed") as "breed" | "discipline",
    }));
  const canonical = normalizeFreeText(raw, aliases, "breed");
  const { error } = await sb.from("barnboss_free_text").insert({
    owner_id: me.userId, kind: "breed", raw_label: raw, canonical_label: canonical, status: "normalized",
  });
  if (error) return;
  revalidatePath("/barn/board");
}
