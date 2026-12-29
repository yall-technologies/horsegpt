"use server";
import { getTz } from "@core/config/tz";
import { send } from "../data/call";
import { told, type Told } from "../data/words";
import { formOf } from "../domain/forms";
import { carried, isId, parseForm } from "../domain/parse-form";
import type { FormSpec, Values } from "../domain/spec";

const STALE: Told = { ok: false, message: "Reload the page and try again." };
const asArgs = (v: Values) => Object.fromEntries(Object.entries(v).map(([k, x]) => [`p_${k}`, x]));

/** `ref` is made on the phone before the first try, so the same form sent twice is saved once. */
async function store(spec: FormSpec, id: string | null, values: Values, ref: string | null) {
  const { fn, table = "", one, once } = spec;
  if (ref && once) return send(once, (sb) => sb.rpc(once, { p_ref: ref, ...asArgs(values) }));
  if (fn) return send(fn, (sb) => sb.rpc(fn, asArgs(values)));
  if (id) return send(table, (sb) => sb.from(table).update(values).eq("id", id).select("id").single());
  if (one) {
    // Change the row, or add it when there is none. Not an upsert: that has to read every box back, and a price can be saved but not read from its table.
    const row = Object.fromEntries(one.split(",").map((k) => [k, values[k]]));
    const changed = await send<{ id: string }[]>(table, (sb) => sb.from(table).update(values).match(row).select("id"));
    if (!changed.ok || changed.data?.length) return changed;
  }
  return send(table, (sb) => sb.from(table).insert(ref ? { id: ref, ...values } : values).select("id").single());
}

/** Saves any form in domain/forms. The database decides who may; this only reads the boxes. */
export async function saveForm(_: Told | null, f: FormData): Promise<Told> {
  const spec = formOf(String(f.get("form") ?? ""));
  const id = String(f.get("id") ?? "");
  if (!spec || (id && !isId(id))) return STALE;
  const ref = String(f.get("ref") ?? "");
  const read = parseForm(spec, f, await getTz());
  if (!read.ok) return read;
  const sent = await store(spec, id || null, { ...read.values, ...carried(f) }, isId(ref) ? ref : null);
  const no = sent.ok && typeof sent.data === "string" ? spec.not?.[sent.data] : undefined;
  return no ? { ok: false, message: no } : told(sent, spec.saved);
}
