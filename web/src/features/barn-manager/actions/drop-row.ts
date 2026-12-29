"use server";
import { send } from "../data/call";
import { told, type Told } from "../data/words";
import { DROPS, type DropKey } from "../domain/doings";
import { formOf } from "../domain/forms";
import { isId } from "../domain/parse-form";

/** Takes one row away: a form's own row, or one of the short list in DROPS. */
export async function dropRow(kind: string, id: string): Promise<Told> {
  const spec = formOf(kind);
  const drop = spec?.table && spec.gone ? { table: spec.table, done: spec.gone } : Object.hasOwn(DROPS, kind) ? DROPS[kind as DropKey] : null;
  if (!drop || !isId(id)) return { ok: false, message: "Reload the page and try again." };
  const r = await send<unknown[]>(drop.table, (sb) => sb.from(drop.table).delete().eq("id", id).select("id"));
  if (r.ok && !r.data?.length) return { ok: false, message: "You can't remove this one." };
  return told(r, drop.done);
}
