"use server";
import { headers } from "next/headers";
import { inviteLink } from "@/lib/barn-team";
import { createHorseShare } from "@/lib/data/barn-team";
import { callName, listHorses } from "@/lib/data/care";

// "Ask my vet": one-time links that let a vet see and add to chosen horses' health records, plus a "send me my records"
// note. Nothing is sent from here: the owner copies, texts or emails the message themselves.
export type AskVetResult = { ok: boolean; message?: string; text?: string; links?: { horse: string; link: string }[]; email?: string };
const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again.";

async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return process.env.NEXT_PUBLIC_SITE_URL ?? `${proto}://${host}`;
}

export async function askVetAction(_: AskVetResult | null, f: FormData): Promise<AskVetResult> {
  try {
    const ids = [...new Set(f.getAll("horse").map(String))].slice(0, 12);
    const access = f.get("access") === "on";
    const request = f.get("request") === "on";
    const note = String(f.get("note") ?? "").trim().slice(0, 600);
    const vetName = String(f.get("vet") ?? "").trim().slice(0, 80);
    const email = String(f.get("email") ?? "").trim().slice(0, 200);
    if (!ids.length) return { ok: false, message: "Pick at least one horse." };
    if (!access && !request) return { ok: false, message: "Choose what you want: access for your vet, a request for records, or both." };
    const { rows } = await listHorses();
    const mine = new Map(rows.map((h) => [h.id, callName(h)]));
    const base = await origin();
    const links: { horse: string; link: string }[] = [];
    if (access) {
      for (const id of ids) {
        const name = mine.get(id);
        if (!name) return { ok: false, message: "One of those horses isn't on your list." };
        const r = await createHorseShare({ animalId: id, role: "vet", email: null, canSeeHealth: true, healthAreas: [], canEdit: true });
        if (!r.ok) return { ok: false, message: `${name}: ${r.error}` };
        links.push({ horse: name, link: inviteLink(base, r.code) });
      }
    }
    const names = ids.map((i) => mine.get(i)).filter((n): n is string => Boolean(n));
    const lines: string[] = [`Hi${vetName ? ` ${vetName}` : ""},`];
    if (access) lines.push("I use HorseGPT to keep my horses' health records in one place. These links let you open each horse's health records and add to them. Each link works once, for the first person who opens it while signed in (free to join), and expires in 7 days:", ...links.map((l) => `${l.horse}: ${l.link}`));
    if (request) lines.push(`${access ? "Also, could" : "Could"} you send me the records you have for ${names.join(", ")}? Vaccines, Coggins, dental, treatments and any lab work are the most useful. A photo or PDF is fine, or add them through the link above.`);
    if (note) lines.push(note);
    lines.push("Thank you!");
    return { ok: true, text: lines.join("\n\n"), links, email: email.includes("@") ? email : "" };
  } catch { return { ok: false, message: OFFLINE }; }
}
