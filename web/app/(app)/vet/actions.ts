"use server";
import { revalidatePath } from "next/cache";
import { addDays, isYmd, longDate, todayIn } from "@/lib/care-dates";
import { createCareInvoice, billedRecords } from "@/lib/data/invoices";
import { addVisit, getPatient, isClientOf, listVisits, myPractice } from "@/lib/data/vet";
import { billLine, isVisitType } from "@/lib/vet";
import { money, parseCents, type BillPick } from "@/lib/invoices";
import { getMe } from "@core/supabase/server";
import { getTz } from "@core/config/tz";

// Writes for the vet screens. Each returns plain words the screen shows (and reads out).
export type VetResult = { ok: boolean; message: string } | null;
const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again.";
const str = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
const refresh = (horse: string) => { revalidatePath("/vet"); revalidatePath(`/vet/${horse}`); revalidatePath("/care/[horseId]", "page"); revalidatePath("/money/bills"); };

export async function logVisitAction(_: VetResult, f: FormData): Promise<VetResult> {
  try {
    const horse = str(f, "horse", 40);
    const p = await getPatient(horse);
    if (!p) return { ok: false, message: "That horse isn't shared with you." };
    if (!p.canSeeHealth || !p.canEdit) return { ok: false, message: `${p.name}'s owner hasn't let you add records yet. Ask them to allow editing when they share the horse.` };
    const type = str(f, "type", 20);
    if (!isVisitType(type)) return { ok: false, message: "Pick what you did: exam, treatment or medicine." };
    const today = todayIn(await getTz());
    const date = str(f, "date", 10) || today;
    if (!isYmd(date) || date > addDays(today, 1)) return { ok: false, message: "Pick the day of the visit. It can't be in the future." };
    const recheck = str(f, "recheck", 10);
    if (recheck && (!isYmd(recheck) || recheck < date)) return { ok: false, message: "The recheck day must be on or after the visit." };
    const findings = str(f, "findings", 2000), product = str(f, "product", 120), dose = str(f, "dose", 120), headline = str(f, "headline", 100);
    if (!findings && !product && !headline) return { ok: false, message: "Write what you found or did, so the owner can read it." };
    if (type === "medicine" && !product) return { ok: false, message: "Name the medicine." };
    const me = await getMe();
    const vetName = me ? `${me.firstName} ${me.lastName}`.trim() : "Vet";
    const saved = await addVisit({ animalId: horse, type, date, headline: headline || null, findings: findings || null, product: product || null, dose: dose || null, recheckOn: recheck || null, vetName });
    if (!saved.ok) return { ok: false, message: /row-level security|42501/i.test(saved.error) ? "The owner hasn't let you add records on this horse." : saved.error };
    refresh(horse);
    return { ok: true, message: `Saved for ${p.name}. The owner sees it on ${p.name}'s health page${recheck ? `, and the recheck is on the calendar for ${longDate(recheck)}` : ""}. Scroll down to bill it.` };
  } catch { return { ok: false, message: OFFLINE }; }
}

export async function billOwnerAction(_: VetResult, f: FormData): Promise<VetResult> {
  try {
    const horse = str(f, "horse", 40);
    const p = await getPatient(horse);
    if (!p) return { ok: false, message: "That horse isn't shared with you." };
    const { practice } = await myPractice();
    if (!practice) return { ok: false, message: "Set up your practice page first (Profiles, then a business). Bills go out from it." };
    if (!(await isClientOf(practice.id, p.ownerId))) return { ok: false, message: `${p.name}'s owner has to join your practice as a client before you can bill them. Send them the invite below.` };
    const ids = [...new Set(f.getAll("visit").map(String))];
    if (!ids.length) return { ok: false, message: "Tick at least one visit to bill." };
    const visits = (await listVisits(horse)).rows.filter((v) => ids.includes(v.id) && v.mine);
    if (visits.length !== ids.length) return { ok: false, message: "I can only bill visits you logged on this horse. Reload the page and try again." };
    const already = await billedRecords(ids);
    if (already.size) return { ok: false, message: "One of those visits is already on a bill. Reload the page to see which." };
    const picks: BillPick[] = [];
    for (const v of visits) {
      const cents = parseCents(str(f, `amt_${v.id}`, 14));
      if (cents == null) return { ok: false, message: `Type a price for "${v.title || "the visit"}", like 85 or 120.50.` };
      picks.push({ recordId: v.id, animalId: horse, description: billLine(v.title, longDate(v.date)), cents });
    }
    const today = todayIn(await getTz());
    const total = picks.reduce((n, x) => n + x.cents, 0);
    const r = await createCareInvoice({ barn: practice.id, clientUserId: p.ownerId, picks, dueOn: addDays(today, 30), notes: str(f, "notes", 500) || null, today });
    if (!r.ok) return { ok: false, message: r.error };
    refresh(horse);
    return { ok: true, message: `Bill for ${money(total)} sent to ${p.name}'s owner. They can pay it online from Money, then Bills.` };
  } catch { return { ok: false, message: OFFLINE }; }
}
