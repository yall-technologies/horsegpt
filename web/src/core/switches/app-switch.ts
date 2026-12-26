import "server-only";
import { cache } from "react";
import { supabaseServer } from "@core/supabase/server";
import type { SwitchKey } from "@core/policy/live-flag";
import { appIsOn } from "./app-switch-core";

/** One app's Admin on/off switch (horsegpt.feature_flags, read through flags(), the members' door). */
export const appSwitch = cache(async (key: SwitchKey): Promise<boolean> => {
  const { data, error } = await (await supabaseServer()).rpc("flags");
  if (error) console.error("app switch read", key, error.message);
  return appIsOn(error ? null : data, key);
});
