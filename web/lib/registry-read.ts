import "server-only";
import { RegistryUnavailable } from "@/lib/registry";
import { serveLive } from "@core/records/serve-live";
import { sharedFetchCache } from "@/lib/shared-cache";

// Wave 4 read-only lookups in the results/registry database (yalls-backend): stallions, incentives,
// sale results, name checks. Same key-gated pattern as lib/registry.ts. Contract: Wave 4 contract Doc https://docs.google.com/document/d/1W9c1COi9jnZBxIAjaYGAV7Vc1Z_AXrfth4AJ_u8CFtA.
export async function registryRpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  return serveLive(fn, args, await ask<T>(fn, args), ask);
}

async function ask<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const url = process.env.REGISTRY_SUPABASE_URL;
  const pub = process.env.REGISTRY_PUBLISHABLE_KEY;
  const key = process.env.HORSE_LOOKUP_KEY;
  if (!url || !pub || !key) throw new RegistryUnavailable("Horse records are not connected yet.");
  const res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: pub, "Content-Type": "application/json" },
    body: JSON.stringify({ p_key: key, ...args }),
    ...sharedFetchCache(fn),
    signal: AbortSignal.timeout(8000),
  });
  if (res.status === 404) throw new RegistryMissing(fn);
  if (!res.ok) throw new RegistryUnavailable(`Horse records did not answer (${res.status}).`);
  return (await res.json()) as T;
}

// The function isn't in the database yet (backend still applying): screens show their empty state, not an error.
export class RegistryMissing extends Error {}

export type RegistryLoaded<T> = { rows: T[]; state: "ok" | "missing" | "error"; problem?: string };

export async function registryRows<T>(fn: string, args: Record<string, unknown>): Promise<RegistryLoaded<T>> {
  try {
    const out = await registryRpc<T[] | T | null>(fn, args);
    return { rows: Array.isArray(out) ? out : out == null ? [] : [out], state: "ok" };
  } catch (e) {
    if (e instanceof RegistryMissing) return { rows: [], state: "missing" };
    return { rows: [], state: "error", problem: e instanceof Error ? e.message : "Horse records could not be read right now." };
  }
}
