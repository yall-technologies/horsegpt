"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isSide } from "../domain/fact-words";
import { LINK_TEXT, LONG_TEXT, NOTE_TEXT } from "../domain/text-limits";
import { factsTool } from "../services/facts-tool";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const FIELD = /^[a-z_]{2,30}$/;
const s = (f: FormData, k: string, n: number) => String(f.get(k) ?? "").trim().slice(0, n);

// Horse page facts panel (W8): Use this / Not this, ask for a fix to a locked field, "Is this the sire?" Yes, make an
// unclaimed parent page, and claim an unclaimed page with proof.
export async function factsAction(form: FormData) {
  const horse = s(form, "horse", LINK_TEXT);
  const back = s(form, "back", LINK_TEXT);
  if (!UUID.test(horse) || !back.startsWith("/horses/")) return;
  const tool = String(form.get("tool") ?? "");
  const fact = s(form, "fact", LINK_TEXT), field = s(form, "field", LINK_TEXT), side = form.get("side"), parent = s(form, "parent", LINK_TEXT);
  const proof = form.get("proof");
  const r = tool === "pick" && UUID.test(fact) ? await factsTool("pick", { horse, fact, use: form.get("use") === "1" })
    : tool === "fix" && FIELD.test(field) ? await factsTool("fix", { horse, field, value: s(form, "value", NOTE_TEXT), note: s(form, "note", LONG_TEXT), link: s(form, "link", LINK_TEXT) })
    : tool === "link" && isSide(side) && UUID.test(parent) ? await factsTool("link", { horse, side, parent })
    : tool === "unclaimed" && isSide(side) ? await factsTool("unclaimed", { horse, side })
    : tool === "claim" ? await factsTool("claim", { horse, note: s(form, "note", LONG_TEXT), proof: proof instanceof File ? proof : null })
    : { ok: false as const, error: "That didn't save. Try again." };
  revalidatePath(back);
  const sep = back.includes("?") ? "&" : "?";
  redirect(`${back}${sep}${r.ok ? `facts=${tool}` : `facts_error=${encodeURIComponent(r.error)}`}#facts`);
}
