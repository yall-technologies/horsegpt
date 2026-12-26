import "server-only";
import { readRows, save } from "./call";

// Keeping a stop, and corrections to one.
export async function savedStops(): Promise<Set<string>> {
  return new Set((await readRows<{ stop_id: string }>("savedStops", (sb) => sb.from("stop_saves").select("stop_id"))).rows.map((r) => r.stop_id));
}
export const keepStop = (stop: string) => save("keepStop", (sb) => sb.from("stop_saves").insert({ stop_id: stop }));
export const unkeepStop = (stop: string) => save("unkeepStop", (sb, me) => sb.from("stop_saves").delete().eq("stop_id", stop).eq("user_id", me));

export type StopFix = { id: string; stop_id: string; field: string; value: string; created_at: string; stop: { name: string; state: string } | null };
export const openStopFixes = () => readRows<StopFix>("openStopFixes", (sb) => sb.from("stop_fixes").select("id,stop_id,field,value,created_at,stop:travel_stops(name,state)").eq("status", "open").order("created_at"));
export const sendStopFix = (stop: string, field: string, value: string) => save("sendStopFix", (sb) => sb.rpc("stop_fix_send", { p_stop: stop, p_field: field, p_value: value }));
export const decideStopFix = (id: string, take: boolean) => save("decideStopFix", (sb) => sb.rpc("stop_fix_decide", { p_id: id, p_take: take }));
