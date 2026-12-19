"use server";
import { getTz } from "@core/config/tz";
import { revalidatePath } from "next/cache";
import { saveForm, signForm } from "@/lib/data/waivers";

export type WaiverResult = { ok: boolean; message: string; id?: string } | null;
const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again.";
const str = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const KINDS = ["waiver", "boarding", "lesson", "training", "sale", "other"];

export async function saveFormAction(_: WaiverResult, f: FormData): Promise<WaiverResult> {
  try {
    const profile = str(f, "profile", 40), id = str(f, "id", 40);
    const title = str(f, "title", 120), body = str(f, "body", 20000), kind = KINDS.includes(str(f, "kind", 20)) ? str(f, "kind", 20) : "waiver";
    if (!isUuid(profile)) return { ok: false, message: "Pick the barn or business." };
    if (title.length < 3) return { ok: false, message: "Give the form a title, like Liability waiver." };
    if (body.length < 20) return { ok: false, message: "Paste or type the full text people agree to." };
    const r = await saveForm({ id: isUuid(id) ? id : null, profile, title, body, kind, active: str(f, "active", 5) !== "no" });
    if (!r.ok) return { ok: false, message: r.error };
    revalidatePath("/barn/waivers");
    return { ok: true, message: id ? "Saved. New signatures use the new text; past signatures keep what was signed." : "Saved. Send people the sign link below.", id: r.id };
  } catch { return { ok: false, message: OFFLINE }; }
}

export async function signAction(_: WaiverResult, f: FormData): Promise<WaiverResult> {
  try {
    const form = str(f, "form", 40), name = str(f, "typed_name", 120);
    if (!isUuid(form)) return { ok: false, message: "This form link isn't right. Ask for a new link." };
    if (f.get("agree") !== "yes") return { ok: false, message: "Tick 'I have read and agree' to sign." };
    if (name.length < 3) return { ok: false, message: "Type your full name to sign." };
    const r = await signForm({ form, typedName: name, forMinor: str(f, "for_minor", 120) || null, horse: str(f, "horse", 120) || null });
    if (!r.ok) return { ok: false, message: r.error };
    revalidatePath(`/waiver/${form}`); revalidatePath("/barn/waivers");
    return { ok: true, message: `Signed by ${name}, ${new Date().toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: await getTz() })}. A copy is kept below.`, id: r.id };
  } catch { return { ok: false, message: OFFLINE }; }
}
