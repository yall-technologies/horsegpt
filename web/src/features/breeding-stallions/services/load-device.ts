import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { Device } from "../domain/watches-types";

/** Her alarm device's private address, for the people who run her watch. */
export async function loadDevice(breedingId: string): Promise<Device | null> {
  const sb = await supabaseServer();
  return (await loadRows<Device>(sb.rpc("foal_device", { p_breeding: breedingId }))).rows[0] ?? null;
}
