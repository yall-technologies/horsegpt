import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { ExistingRecord } from "../domain/extract-core";
import { myHorsesRpc } from "@/lib/data/horses";
import { Result, fail, ok } from "../domain/uploads-data-shared";

// The member's own horses, for matching before anything is created.
export async function myRecordsForMatching(): Promise<Result<ExistingRecord[]>> {
  const sb = await supabaseServer();
  const { data, error } = await myHorsesRpc();
  if (error) return fail(error, "Your records");
  return ok(((data ?? []) as { id: string; name: string; registry_ref: string | null }[]).map((h) => ({ id: h.id, kind: "horse" as const, name: h.name, reg_no: h.registry_ref })));
}
