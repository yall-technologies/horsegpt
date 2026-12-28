import "server-only";
import { cache } from "react";
import { supabaseServer } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";
import { TOOLS_SETTING_KEYS } from "../config/tools-settings";
import { mergeToolsRules, type ToolsRules } from "../config/tools-defaults";

/** The calculators' live numbers from the Admin settings. A missing row or a failed read keeps the published defaults. */
export const loadToolsRules = cache(async (): Promise<ToolsRules> => {
  try {
    const sb = supabaseService() ?? (await supabaseServer());
    const { data, error } = await sb.from("system_settings").select("key, value").in("key", TOOLS_SETTING_KEYS);
    if (error) console.error("tools settings read", error.message);
    return mergeToolsRules((data ?? []) as { key: string; value: unknown }[]);
  } catch (e) {
    console.error("tools settings read", e instanceof Error ? e.message : "failed");
    return mergeToolsRules([]);
  }
});
