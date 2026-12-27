"use server";
import { send } from "../data/call";
import { told, type Told } from "../data/words";
import { doingOf } from "../domain/doings";

/** One tap, one database function. Only the functions and the inputs named in domain/doings.ts get through. */
export async function doThing(key: string, args: Record<string, string>): Promise<Told> {
  const doing = doingOf(key);
  if (!doing || doing.takes.some((k) => typeof args[k] !== "string")) return { ok: false, message: "Reload the page and try again." };
  const given = Object.fromEntries(doing.takes.map((k) => [`p_${k}`, args[k]]));
  return told(await send(doing.fn, (sb) => sb.rpc(doing.fn, { ...given, ...doing.fixed })), doing.done);
}
