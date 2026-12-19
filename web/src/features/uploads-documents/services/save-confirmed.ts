import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { Decisions, HorseRecordData, WritePlan } from "../domain/extract-core";
import { Result, fail, ok } from "../domain/uploads-data-shared";
import { FIELD, LIST } from "../config/limits";

const SEXES = new Set(["mare", "stallion", "gelding", "filly", "colt"]);


// Writes what the member said yes to. Called only after the review is answered.
// The horse becomes (or reuses) one of the member's horsegpt.animals rows, and the upload's files are tied to it.
// Ancestors and people from the paper are shown on the review only: the backend has no way yet to keep a
// pedigree horse or a person by name alone (see the report to the backend thread). Sire and dam names go on the horse.
export async function saveConfirmed(batchId: string, _decisions: Decisions, record: HorseRecordData, plan: WritePlan): Promise<Result<{ recordId: string | null }>> {
  if (!plan.saveHorse) return ok({ recordId: null }); // nothing saved; the files stay in Uploads to review later
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return { ok: false, error: "Sign in again to save." };
  const reg = plan.horse.registry_ids[0] ?? null;
  const name = plan.horse.name.trim().slice(0, FIELD.line) || record.name.slice(0, FIELD.line);
  // The same horse already on the member's list (same registry record, or same name): use it.
  const mine = await sb.from("animals").select("id,name,registry_ref").eq("owner_id", auth.user.id).is("hidden_at", null).limit(LIST.myHorses);
  if (mine.error) return fail(mine.error, "Saving the horse");
  const same = ((mine.data ?? []) as { id: string; name: string; registry_ref: string | null }[])
    .find((h) => (reg && h.registry_ref === reg) || h.name.trim().toUpperCase() === name.toUpperCase());
  let recordId = same?.id ?? null;
  if (!recordId) {
    const foaled = record.facts.find((f) => /^foaled$/i.test(f.label))?.value.match(/\b(19[5-9]\d|20\d\d)\b/)?.[1];
    const sex = record.sex?.toLowerCase().trim() ?? "";
    const { data, error } = await sb.from("animals").insert({
      name, registry_ref: reg, sex: SEXES.has(sex) ? sex : null, foal_year: foaled ? Number(foaled) : null,
      sire: record.pedigree.find((p) => p.path === "S")?.name.slice(0, FIELD.line) ?? null, dam: record.pedigree.find((p) => p.path === "D")?.name.slice(0, FIELD.line) ?? null,
    }).select("id").single();
    if (error || !data) return fail(error, "Saving the horse");
    recordId = (data as { id: string }).id;
  }
  const { error: e2 } = await sb.from("uploads").update({ animal_id: recordId }).eq("batch_id", batchId).eq("owner_id", auth.user.id);
  if (e2) return fail(e2, "Saving");
  // The ancestors the paper shows (S, D, SS, SD ...) are kept on the horse with the upload as their source.
  if (!same) {
    for (const n of record.pedigree) {
      if ((n.status !== "new" && n.status !== "linked") || !/^[SD]{1,5}$/.test(n.path) || !n.name.trim()) continue;
      const path = [...n.path].map((c) => (c === "S" ? "sire" : "dam")).join(".");
      const { error } = await sb.rpc("animal_ancestor_set", {
        p_animal: recordId, p_path: path, p_registry_id: n.regNo?.slice(0, FIELD.name) ?? null, p_name: n.name.slice(0, FIELD.line), p_parent_animal: null, p_source: "upload", p_source_ref: `upload:${batchId}`,
      });
      if (error) console.error("[uploads] animal_ancestor_set:", error.message);
    }
  }
  return ok({ recordId });
}
