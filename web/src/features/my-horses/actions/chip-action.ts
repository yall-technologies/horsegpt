"use server";
import { redirect } from "next/navigation";
import { LONG_TEXT, SHORT_TEXT } from "../domain/text-limits";
import { chipTool } from "../services/chip-tool";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// /horses/chip: look up a chip number, or tell the owner of the horse that was found.
export async function chipAction(form: FormData) {
  if (form.get("tool") === "tell") {
    const lookup = String(form.get("lookup") ?? "");
    const r = UUID.test(lookup) ? await chipTool("tell", { lookup, note: String(form.get("note") ?? "").slice(0, LONG_TEXT) }) : { ok: false as const, error: "That didn't work." };
    redirect(`/horses/chip?${r.ok ? "told=1" : `error=${encodeURIComponent(r.error)}`}`);
  }
  const r = await chipTool("find", { number: String(form.get("number") ?? "").slice(0, SHORT_TEXT) });
  if (!r.ok) redirect(`/horses/chip?error=${encodeURIComponent(r.error)}`);
  const d = r.data;
  if (d?.found && d.horse) redirect(`/horse/m/${d.horse}`);
  redirect(`/horses/chip?${d?.found ? `found=${d.lookup}` : "none=1"}`);
}
