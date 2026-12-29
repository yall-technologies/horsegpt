import "server-only";
import { supabaseService } from "@core/supabase/service";
import { liveNumbers, liveText } from "@core/policy/live";
import { makeProvider, type BillingSource, type ChatModel, type EmbeddingModel, type ProviderKind } from "../port";
import { orderPool } from "./order";
import { keyRests, restKey } from "./key-health";
import { platformKeys, platformPicks, type FallbackRoute } from "./platform-default";
import { builtinModels } from "./builtin-models";
import { placesFor } from "./places-for";
import { isOwnHost, isOwnModel } from "./own-computer";
import { answersNow } from "./answers-now";
import type { AiJob, Place } from "./job-places";
import { NoModelAvailable } from "./no-model";
import { reportAccount } from "./report";

// The models to try for one preset and one kind of job, best first. Admin says where the job may run (own computers,
// cloud) and in what order; within each place the admin pool (horsegpt.ai_pool_waits) gives the models. Keys come from Vault
// through the service role only. Healthy accounts only: the circuit breaker keeps cooling ones out.
// The built-in cloud accounts (server environment keys) answer only when cloud is allowed and Admin has no usable
// cloud account. Each use is logged. A place that isn't allowed is never asked.
// provider and modelId are kept apart: provider is the account's name in Admin, modelId is exactly what the account calls
// the model. label joins them for logs only and is never saved. seat = the account or built-in key behind it.
export type Slot = { provider: string; modelId: string; label: string; seat: string; timeoutMs?: number; readsImages?: boolean; model: ChatModel; embedder: () => EmbeddingModel; billing: BillingSource; account?: string; rests?: () => boolean; failed?: (e: unknown) => void };
type Row = { account_id: string; account_label: string; kind: ProviderKind; base_url: string; share_of_traffic: number; model_id: string; reads_images: boolean; priority: number; api_key: string; timeout_ms?: number | null };
type PlacedRow = Row & { share: number; place: Place };

const BUILTIN = ["ollama", "ollama-backup"] as const; // the main and the backup key of the server environment
const FALLBACK_ROUTES: readonly string[] = ["fast", "tools", "deep", "vision"];

async function builtinSlots(preset: string): Promise<Slot[]> {
  const keyCount = platformKeys(process.env).length;
  if (!keyCount || !FALLBACK_ROUTES.includes(preset)) return [];
  const [dials, names] = await Promise.all([liveNumbers(["ai_platform_first_key", "ai_account_cooldown_seconds"] as const), builtinModels()]);
  const picks = platformPicks(preset as FallbackRoute, names, process.env, Infinity, dials.ai_platform_first_key);
  console.warn("ai pool: using the built-in cloud account", preset);
  return Promise.all(picks.map(async (p) => {
    const provider = await makeProvider({ kind: "ollama", apiKey: p.apiKey, baseUrl: process.env.OLLAMA_BASE_URL, label: "Platform default", billing: "platform" });
    const name = BUILTIN[p.keyIndex] ?? BUILTIN[0];
    return { provider: name, modelId: p.model, label: `${name}/${p.model}`, seat: name, readsImages: p.model === names.vision, model: provider.chatModel(p.model), embedder: () => provider.embeddingModel(p.model), billing: provider.billing,
      rests: () => keyRests(p.keyIndex, keyCount), failed: (e: unknown) => restKey(p.keyIndex, e, dials.ai_account_cooldown_seconds) };
  }));
}

/** The pool's healthy rows, each with where it runs. Ours only when the account says so and Admin named both its address and its model; everything else is cloud. */
async function poolRows(preset: string): Promise<PlacedRow[]> {
  const sb = supabaseService();
  if (!sb) return [];
  const [pool, accounts, hosts, models] = await Promise.all([
    sb.rpc("ai_pool_waits", { p_preset: preset }), sb.from("ai_accounts").select("id, runs_on"), liveText("ai_own_hosts"), liveText("ai_own_models"),
  ]);
  const error = pool.error ?? accounts.error;
  if (error) { console.error("ai pool", error.message); return []; }
  const own = new Set(((accounts.data ?? []) as { id: string; runs_on: string }[]).filter((a) => a.runs_on === "own").map((a) => a.id));
  const ours = (r: Row) => own.has(r.account_id) && isOwnHost(r.base_url, hosts) && isOwnModel(r.model_id, models);
  return ((pool.data ?? []) as Row[]).map((r) => ({ ...r, share: r.share_of_traffic, place: ours(r) ? "own" : "cloud" }));
}

// An account whose address can't be used right now, or a computer of ours that isn't there, is left out and rests; it never stops the others.
async function openSlot(r: PlacedRow): Promise<Slot[]> {
  try {
    const p = await makeProvider({ kind: r.kind, apiKey: r.api_key, baseUrl: r.base_url, label: r.account_label, billing: "platform" });
    if (r.place === "own" && !(await answersNow(r.account_id, r.base_url, r.api_key, r.timeout_ms))) throw new Error("This computer didn't answer.");
    return [{ provider: r.account_label, modelId: r.model_id, label: `${r.account_label}/${r.model_id}`, seat: r.account_id, timeoutMs: r.timeout_ms ?? undefined, readsImages: r.reads_images,
      model: p.chatModel(r.model_id), embedder: () => p.embeddingModel(r.model_id), billing: p.billing, account: r.account_id }];
  } catch (e) {
    await reportAccount(r.account_id, false, (e as Error).message);
    return [];
  }
}

export async function poolSlots(preset: string, job: AiJob): Promise<Slot[]> {
  const places = await placesFor(job);
  const rows = places.length ? await poolRows(preset) : [];
  const slots: Slot[] = [];
  for (const place of places) {
    const here = orderPool(rows.filter((r) => r.place === place));
    slots.push(...(await Promise.all(here.map(openSlot))).flat());
    if (place === "cloud" && !here.length) slots.push(...await builtinSlots(preset));
  }
  if (!slots.length) {
    const why = places.length ? `no healthy account (allowed: ${places.join(", ")})` : "none is allowed";
    throw new NoModelAvailable(`No AI for "${job}" on "${preset}": ${why}. Check Admin > AI accounts.`, { untouched: true });
  }
  return slots;
}
