import "server-only";
import { cache } from "react";
import { loadRows, type Loaded } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";

type MyStallion = { id: string; name: string; barn_name: string | null; is_mine: boolean; can_edit: boolean; waiting: number; booked: number };

/** Every stallion I own, manage or stand. Kept apart from the app's screens, so a save button can use it without loading them. */
export const loadMyStallions = cache(async (): Promise<Loaded<MyStallion>> => {
  const sb = await supabaseServer();
  return loadRows<MyStallion>(sb.rpc("my_stallions"));
});
