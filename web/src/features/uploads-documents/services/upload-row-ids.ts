import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { MyUpload } from "../domain/uploads-data-shared";

export async function uploadRowIds(batchId: string): Promise<string[]> {
  const sb = await supabaseServer();
  const { data } = await sb.rpc("my_uploads", { p_status: null, p_batch: batchId });
  return ((data ?? []) as MyUpload[]).map((r) => r.id);
}
