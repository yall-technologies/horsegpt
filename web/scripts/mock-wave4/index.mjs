// Wave 4 test stand-ins. Each area adds its own file here and is listed below:
//   registry(name, body) -> { code, body } | undefined   (yalls-backend functions, used by mock-services.mjs)
//   supabase(req, url, body) -> { code, body } | undefined (HorseGPT APP tables/rpcs, used by mock-supabase.mjs)
// Sample data only: no real people. Real horse names are fine (public registry facts).
const AREAS = ["breeding", "stallions", "market", "sales", "entities"];
const mods = [];
for (const a of AREAS) {
  try { mods.push(await import(`./${a}.mjs`)); } catch (e) { if (e?.code !== "ERR_MODULE_NOT_FOUND") throw e; }
}
export function wave4Registry(name, body) {
  for (const m of mods) { const r = m.registry?.(name, body); if (r) return r; }
  return undefined;
}
export function wave4Supabase(req, url, body) {
  for (const m of mods) { const r = m.supabase?.(req, url, body); if (r) return r; }
  return undefined;
}
