import "server-only";
import { barnTeam } from "@/lib/data/barn-team";
import type { Alert } from "./rows";

export type Person = { id: string; name: string };
const CREW = new Set(["owner", "manager", "staff", "trainer"]);
/** Who works on each farm these alerts belong to, so one can be handed to someone. */
export async function farmPeople(alerts: Alert[]): Promise<Map<string, Person[]>> {
  const farms = [...new Set(alerts.flatMap((a) => (a.farm_id ? [a.farm_id] : [])))];
  const teams = await Promise.all(farms.map((f) => barnTeam(f)));
  return new Map(farms.map((f, i) => [f, (teams[i]?.rows ?? []).filter((t) => CREW.has(t.role)).map((t) => ({ id: t.user_id, name: t.display_name }))]));
}
