import "server-only";
import { readRows, save } from "./call";

export type PackingList = { id: string; name: string; items: string[] };
export const packingLists = () => readRows<PackingList>("packingLists", (sb) => sb.from("packing_lists").select("id,name,items").order("name"));
export const savePackingList = (id: string | null, name: string, items: string[]) =>
  save("savePackingList", (sb) => (id ? sb.from("packing_lists").update({ name, items }).eq("id", id) : sb.from("packing_lists").insert({ name, items })).select("id"));
export const dropPackingList = (id: string) => save("dropPackingList", (sb) => sb.from("packing_lists").delete().eq("id", id).select("id"));
