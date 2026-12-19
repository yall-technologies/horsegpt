"use server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { inviteLink, isEmail, isShareRole, rolePreset } from "@/lib/barn-team";
import { createHorseShare } from "@/lib/data/barn-team";
import { OFFLINE, ShareResult, isUuid, str } from "../domain/share-actions-shared";
import { LINK_TEXT, ROLE_TEXT, SHORT_TEXT } from "../domain/text-limits";

async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return process.env.NEXT_PUBLIC_SITE_URL ?? `${proto}://${host}`;
}


export async function shareAction(_: ShareResult | null, f: FormData): Promise<ShareResult> {
  try {
    const animal = str(f, "animal", SHORT_TEXT), role = str(f, "role", ROLE_TEXT), email = str(f, "email", LINK_TEXT), page = str(f, "page", LINK_TEXT);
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
