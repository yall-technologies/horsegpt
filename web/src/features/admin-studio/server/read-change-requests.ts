import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { RoadmapChangeRequestRow } from "../domain/change-request-view";

export async function listRoadmapChangeRequests() {
  const sb = await supabaseServer();
  return loadRows<RoadmapChangeRequestRow>(sb.rpc("studio_list_roadmap_change_requests"));
}
