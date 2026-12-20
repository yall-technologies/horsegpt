import "server-only";
import { supabaseServer } from "@core/supabase/server";

export class AuditReasonMissing extends Error {}

/** Live audit-reason minimum from horsegpt.system_settings.audit_reason_min. No fallback number. */
export async function readAuditReasonMin(): Promise<number> {
  const sb = await supabaseServer();
  const { data, error } = await sb.from("system_settings").select("value").eq("key", "audit_reason_min").maybeSingle();
  if (error || data == null || typeof data.value !== "number") {
    throw new AuditReasonMissing("audit_reason_min is missing");
  }
  return data.value;
}

export async function reasonMeetsMin(reason: string): Promise<boolean> {
  return reason.trim().length >= (await readAuditReasonMin());
}
