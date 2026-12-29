import "server-only";
import { cache } from "react";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { toLists, type HealthLists, type ListRow } from "../domain/lists";

const COLUMNS = "id,list,key,label,data,source_label,source_url,checked_on,active,sort";

/** Every line on the health lists, the ones that are off included (Admin's screen shows those too). */
export const healthListRows = cache(async () => {
  const sb = await supabaseServer();
  return loadRows<ListRow>(sb.from("health_lists").select(COLUMNS).order("list").order("sort").order("label"));
});

/** The lists the health screens go by. failed: they didn't load, so medicine clashes and state limits were not checked; no drug groups or travel rules is never "nothing to warn about". */
export const healthLists = cache(async (): Promise<HealthLists & { failed: boolean }> => {
  const read = await healthListRows();
  return { ...toLists(read.rows), failed: read.state !== "ok" };
});
