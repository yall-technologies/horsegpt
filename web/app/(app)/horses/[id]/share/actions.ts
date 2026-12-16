"use server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { inviteLink, isEmail, isShareRole, rolePreset } from "@/lib/barn-team";
import { createHorseShare, removeHorseShare } from "@/lib/data/barn-team";

// One-horse share links for a vet, farrier, trainer or family member. The database checks the owner and the role.
export type ShareResult = { ok: boolean; message: string; link?: string };
const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again.";
const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return process.env.NEXT_PUBLIC_SITE_URL ?? `${proto}://${host}`;
}

export async function shareAction(_: ShareResult | null, f: FormData): Promise<ShareResult> {
  try {
    const animal = str(f, "animal", 40), role = str(f, "role", 20), email = str(f, "email", 200), page = str(f, "page", 200);
    if (!isUuid(animal)) return { ok: false, message: "This horse can't be shared from here." };
    if (!isShareRole(role)) return { ok: false, message: "Pick who you are sharing with." };
    if (email && !isEmail(email)) return { ok: false, message: "That email doesn't look right. Fix it, or leave it empty for a one-time link." };
    const p = rolePreset(role);
    const health = f.has("health") ? f.get("health") === "on" : p.health;
    const hoof = f.get("hoof") === "on";
    const r = await createHorseShare({ animalId: animal, role, email: email || null, canSeeHealth: health,
      healthAreas: health ? [] : hoof ? ["farrier"] : [], canEdit: f.get("edit") === "on" });
    if (!r.ok) return { ok: false, message: r.error };
    if (page.startsWith("/horses/")) revalidatePath(page);
    return { ok: true, link: inviteLink(await origin(), r.code),
      message: email ? `Link made for ${email}. It works once, only for that email, for 7 days.` : "Link made. It works once, for the first person who opens it while signed in, for 7 days. Send it only to them." };
  } catch { return { ok: false, message: OFFLINE }; }
}

// On success the row leaves the list, so the page itself shows the result at the top (?done=...).
export async function stopShareAction(_: ShareResult | null, f: FormData): Promise<ShareResult> {
  const animal = str(f, "animal", 40), kind = str(f, "kind", 10), id = str(f, "id", 40), page = str(f, "page", 200);
  if (!isUuid(animal) || !isUuid(id) || (kind !== "share" && kind !== "link")) return { ok: false, message: "That share isn't on this horse." };
  let r;
  try { r = await removeHorseShare(animal, kind, id); } catch { return { ok: false, message: OFFLINE }; }
  if (!r.ok) return { ok: false, message: r.error };
  if (!page.startsWith("/horses/")) return { ok: true, message: kind === "share" ? "Stopped sharing." : "Link turned off." };
  revalidatePath(page);
  redirect(`${page}?done=${kind === "share" ? "stopped" : "link_off"}`);
}
