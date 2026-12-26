import "server-only";
import { readRows, save } from "./call";

export type Rig = { id: string; name: string; kind: "trailer" | "truck" };
export type RigFacts = { rig_type: string | null; stalls: number | null; empty_lb: number | null; max_lb: number | null; tow_lb: number | null; length_ft: number | null; height_ft: number | null; plate: string | null; tire_size: string | null };
export type RigCheck = { id: string; equipment_id: string; kind: string; label: string | null; done_on: string | null; due_on: string | null; odometer: number | null; notes: string | null; created_at: string };

export const rigs = () => readRows<Rig>("rigs", (sb) => sb.from("equipment").select("id,name,kind").in("kind", ["trailer", "truck"]).order("name"));
export const addRig = (kind: Rig["kind"], name: string) => save("addRig", (sb, me) => sb.from("equipment").insert({ created_by: me, kind, name }).select("id"));
export async function rigFacts(ids: string[]): Promise<Map<string, RigFacts>> {
  if (!ids.length) return new Map();
  const r = await readRows<RigFacts & { equipment_id: string }>("rigFacts", (sb) => sb.from("rig_facts").select("equipment_id,rig_type,stalls,empty_lb,max_lb,tow_lb,length_ft,height_ft,plate,tire_size").in("equipment_id", ids));
  return new Map(r.rows.map((x) => [x.equipment_id, x]));
}
export const saveRigFacts = (id: string, f: RigFacts) => save("saveRigFacts", (sb) => sb.from("rig_facts").upsert({ equipment_id: id, ...f }, { onConflict: "equipment_id" }).select("id"));
export const rigChecks = (ids: string[]) => (ids.length ? readRows<RigCheck>("rigChecks", (sb) => sb.from("rig_checks").select("id,equipment_id,kind,label,done_on,due_on,odometer,notes,created_at").in("equipment_id", ids).order("created_at", { ascending: false })) : Promise.resolve({ rows: [] as RigCheck[], failed: false }));
export const addRigCheck = (id: string, c: Omit<RigCheck, "id" | "equipment_id" | "created_at">) => save("addRigCheck", (sb) => sb.from("rig_checks").insert({ equipment_id: id, ...c }).select("id"));
export const dropRigCheck = (id: string) => save("dropRigCheck", (sb) => sb.from("rig_checks").delete().eq("id", id).select("id"));
