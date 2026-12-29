import "server-only";
import { checkEndpoint } from "@core/net";
import { liveNumbers } from "@core/policy/live";

// Admin "Fetch models": asks one account for its live model list. The address passes the SSRF check first
// (https only, never private, loopback or metadata addresses) and redirects are refused, so a reply can't
// bounce the server somewhere private. Tries the OpenAI-style /models list, then Ollama's /api/tags.
export type ModelList = { ok: true; models: string[] } | { ok: false; reason: string };
const MAX_MODELS = 500;
const MS_PER_SECOND = 1000;

async function getJson(url: string, key: string, waitMs: number): Promise<unknown> {
  const checked = await checkEndpoint(url);
  if (!checked.ok) throw new Error(checked.reason);
  const r = await fetch(checked.url, { headers: { authorization: `Bearer ${key}` }, redirect: "error", signal: AbortSignal.timeout(waitMs) });
  if (!r.ok) throw new Error(`The account answered ${r.status}.`);
  return r.json().catch(() => { throw new Error("The account's answer wasn't a list."); }); // never its own words
}

function names(body: unknown): string[] {
  const b = body as { data?: { id?: unknown }[]; models?: { name?: unknown; model?: unknown }[] };
  const raw = b.data?.map((m) => m.id) ?? b.models?.map((m) => m.name ?? m.model) ?? [];
  return [...new Set(raw.filter((x): x is string => typeof x === "string"))].sort().slice(0, MAX_MODELS);
}

export async function listAccountModels(baseUrl: string, key: string): Promise<ModelList> {
  const waitMs = (await liveNumbers(["ai_model_list_wait_seconds"] as const)).ai_model_list_wait_seconds * MS_PER_SECOND;
  const base = baseUrl.replace(/\/+$/, "");
  const tries = [`${base}/models`, `${new URL(base).origin}/api/tags`];
  let reason = "No model list found at that address.";
  for (const url of tries) {
    try { const got = names(await getJson(url, key, waitMs)); if (got.length > 0) return { ok: true, models: got }; }
    catch (e) { reason = (e as Error).message; }
  }
  return { ok: false, reason };
}
