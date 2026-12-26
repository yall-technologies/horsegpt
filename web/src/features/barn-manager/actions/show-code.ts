"use server";
import { send } from "../data/call";
import { isId } from "../domain/parse-form";

/** Reads one gate code. The database writes down who looked. */
export async function showCode(pin: string): Promise<{ code?: string; error?: string }> {
  if (!isId(pin)) return { error: "Reload the page and try again." };
  const r = await send<string>("barn_code_show", (sb) => sb.rpc("barn_code_show", { p_pin: pin }));
  return r.ok ? { code: r.data } : { error: r.error };
}
