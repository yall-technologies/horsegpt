import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { SloReadings } from "../domain/slo-words";
import { readGraphHealth } from "./read-graph";
import { readStudioTelemetry } from "./telemetry";

async function countApiKeys(): Promise<number | null> {
  const sb = await supabaseServer();
  const { count, error } = await sb.from("public_api_keys").select("id", { count: "exact", head: true });
  return error ? null : count;
}

/** One reading for each speed and uptime rule, from the readers Admin Home already uses. */
export async function readSlo(): Promise<SloReadings> {
  const [now, links, apiKeys] = await Promise.all([readStudioTelemetry(), readGraphHealth(), countApiKeys()]);
  return {
    databaseOk: now.database.ok, openFailedJobs: now.database.openDlq, linksToFix: links.state === "ok" ? links.drift : null,
    aiSpentUsd: now.ai.monthSpentUsd, aiCapUsd: now.ai.monthCapUsd, apiKeys,
  };
}
