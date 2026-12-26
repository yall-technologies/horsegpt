import "server-only";
import { cache } from "react";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";

/** Every Admin setting a screen may read, by name. Read once per page. */
export const appSettings = cache(async () => {
  const sb = await supabaseServer();
  const set = new Map((await loadRows<{ key: string; value: unknown }>(sb.rpc("public_settings"))).rows.map((r) => [r.key, r.value]));
  return {
    number: (key: string, fallback: number) => { const v = set.get(key); return typeof v === "number" ? v : fallback; },
    text: (key: string, fallback: string) => String(set.get(key) ?? fallback),
  };
});
