import "server-only";
import { db } from "@core/data/db";
import { loadAll, loadRows } from "@core/data/safe";

export type Project = { id: string; group_id: string; rider_id: string; kind: string; title: string; animal_id: string | null; from_on: string; to_on: string; goals: string | null; story: string | null; status: "open" | "handed_in" | "signed"; signed_name: string | null; signed_at: string | null; leader_note: string | null };
export type Entry = { id: string; rider_id: string; project_id: string | null; kind: string; day: string; what: string; minutes: number | null; cents: number | null; place: string | null; source: string; checked_name: string | null; checked_at: string | null; refused_at: string | null };
const PROJECT = "id,group_id,rider_id,kind,title,animal_id,from_on,to_on,goals,story,status,signed_name,signed_at,leader_note";
const ENTRY = "id,rider_id,project_id,kind,day,what,minutes,cents,place,source,checked_name,checked_at,refused_at";

export async function project(id: string): Promise<Project | null> {
  const { sb } = await db();
  return (await loadRows<Project>(sb.from("club_projects").select(PROJECT).eq("id", id))).rows[0] ?? null;
}
export async function riderProjects(rider: string) {
  const { sb } = await db();
  return loadRows<Project>(sb.from("club_projects").select(PROJECT).eq("rider_id", rider).order("from_on", { ascending: false }));
}
export async function handedIn(group: string) {
  const { sb } = await db();
  return loadRows<Project>(sb.from("club_projects").select(PROJECT).eq("group_id", group).eq("status", "handed_in").order("handed_at"));
}
export async function bookEntries(projectId: string) {
  const { sb } = await db();
  return loadAll<Entry>((from, to) => sb.from("club_entries").select(ENTRY).eq("project_id", projectId).order("day", { ascending: false }).order("id").range(from, to));
}
/** Service hours, one rider's or the whole club's, as far as this viewer may see. */
export async function serviceEntries(by: { group: string } | { rider: string }) {
  const { sb } = await db();
  const mine = () => { const q = sb.from("club_entries").select(ENTRY).eq("kind", "service"); return "group" in by ? q.eq("group_id", by.group) : q.eq("rider_id", by.rider); };
  return loadAll<Entry>((from, to) => mine().order("day", { ascending: false }).order("id").range(from, to));
}
