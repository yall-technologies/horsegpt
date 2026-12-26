import "server-only";
import { notFound, redirect } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { db, loaded } from "@core/data/db";
import { getTz } from "@core/config/tz";
import { classById, eventForOffice, type StallBooking } from "@/lib/data/producer";
import { safeTz } from "@/lib/care-dates";

/** For every print page: signed in, and part of this event's office. */
export async function officeForPrint(eventId: string) {
  if (!(await getMe())) redirect("/sign-in");
  const a = await eventForOffice(eventId);
  if (a === "error") throw new Error("This event can't be read right now.");
  if (!a) notFound();
  return { ...a, tz: safeTz(a.event.timezone ?? (await getTz())) };
}

export async function classForPrint(classId: string) {
  if (!(await getMe())) redirect("/sign-in");
  const k = await classById(classId);
  if (!k) notFound();
  return { k, office: await officeForPrint(k.event_id) };
}

export async function classJudges(classId: string): Promise<number | null> {
  const { sb } = await db();
  const { data } = await sb.from("classes").select("judges").eq("id", classId).maybeSingle();
  return data ? Number((data as { judges: number }).judges) : null;
}

export type Purse = { entries: number; purse: number; added: number };
export async function classPurseLine(classId: string): Promise<Purse | null> {
  const { sb } = await db();
  const { data, error } = await sb.rpc("class_purse", { p_class: classId });
  const r = loaded((data ?? []) as { entries: number; purse_cents: number | string; added_cents: number | string }[], error, "class_purse").rows[0];
  return r ? { entries: Number(r.entries), purse: Number(r.purse_cents), added: Number(r.added_cents) } : null;
}

/** Names of the people who booked stalls, as each lets others see them. */
export async function stallNames(stalls: StallBooking[]): Promise<Map<string, string>> {
  const { sb } = await db();
  const out = new Map<string, string>();
  await Promise.all([...new Set(stalls.map((s) => s.owner_id))].map(async (id) => {
    const { data } = await sb.rpc("member_card", { p_user: id });
    const name = ((data ?? []) as { display_name: string }[])[0]?.display_name;
    if (name) out.set(id, name);
  }));
  return out;
}
