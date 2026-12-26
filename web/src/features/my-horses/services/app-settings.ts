import "server-only";
import { cache } from "react";
import { MY_HORSES_SETTINGS } from "@core/policy/settings-my-horses";
import { supabaseService } from "@core/supabase/service";
import { loadRows } from "@core/data/safe";

type Row = { key: string; value: unknown };

/** This app's Admin settings, by name. Only the server reads them, so members never see the list. Read once per page. */
export const appSettings = cache(async () => {
  const sb = supabaseService();
  const { rows } = sb ? await loadRows<Row>(sb.from("system_settings").select("key, value").in("key", Object.keys(MY_HORSES_SETTINGS))) : { rows: [] };
  const set = new Map(rows.map((r) => [r.key, r.value]));
  return {
    number: (key: string, fallback: number) => { const v = set.get(key); return typeof v === "number" ? v : fallback; },
    text: (key: string, fallback: string) => String(set.get(key) ?? fallback),
  };
});
