import "server-only";
import { cache } from "react";
import { loadRows, type Loaded } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { MyStallion } from "../domain/bookings-types";

/** Every stallion I own, manage or stand. */
export const loadMyStallions = cache(async (): Promise<Loaded<MyStallion>> => {
  const sb = await supabaseServer();
  return loadRows<MyStallion>(sb.rpc("my_stallions"));
});
