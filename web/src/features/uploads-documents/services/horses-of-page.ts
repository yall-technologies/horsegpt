import "server-only";
import { AppHorse, COLS, Sb } from "../domain/app-records-shared";

export async function horsesOfPage(sb: Sb, pageId: string): Promise<AppHorse[]> {
  const { data, error } = await sb.from("animals").select(COLS).eq("farm_id", pageId).is("hidden_at", null).order("name").limit(200);
  if (error) { console.error("page horses", error.message); return []; }
  return (data ?? []) as AppHorse[];
}
