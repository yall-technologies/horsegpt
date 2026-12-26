"use server";
import { barnView } from "../data/barn";
import { send } from "../data/call";
import { listOf } from "../data/options";
import { areas } from "../data/places";
import { barnRules } from "../data/rules";
import { told, type Told } from "../data/words";
import { BASE_KINDS } from "../domain/forms/places";
import { commaKeys } from "../domain/lists";


/** Adds the areas a barn of this kind usually has, leaving out the ones it already has. */
export async function startAreas(): Promise<Told> {
  const { barn } = await barnView(Promise.resolve({}));
  if (!barn) return { ok: false, message: "Pick a barn first." };
  const [rules, kinds, names, have] = await Promise.all([barnRules(barn.barn_id), listOf("operations"), listOf("areaKinds"), areas(barn.barn_id)]);
  const wanted = commaKeys(kinds.find((k) => k.key === rules.operation_key)?.extra ?? "").filter((k) => !have.some((a) => (a.kind_key ?? a.kind) === k));
  if (!wanted.length) return { ok: true, message: "You already have all of them." };
  const rows = wanted.map((k) => ({ barn_id: barn.barn_id, name: names.find((n) => n.key === k)?.label ?? k, kind: BASE_KINDS.has(k) ? k : "other", kind_key: k }));
  return told(await send("barn_places", (sb) => sb.from("barn_places").insert(rows)), `Added: ${rows.map((r) => r.name).join(", ")}.`);
}
