import "server-only";
import { cache } from "react";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { toLists, type ListRow } from "../domain/lists";

const COLUMNS = "id,list,key,label,data,source_label,source_url,checked_on,active,sort";

/** Every line on the health lists, the ones that are off included (Admin's screen shows those too). */
export const healthListRows = cache(async () => {
  const sb = await supabaseServer();
  return loadRows<ListRow>(sb.from("health_lists").select(COLUMNS).order("list").order("sort").order("label"));
});

/** The lists the health screens go by. */
export const healthLists = cache(async () => toLists((await healthListRows()).rows));
