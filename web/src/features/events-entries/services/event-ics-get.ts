import "server-only";
import { NextResponse } from "next/server";
import { siteUrl } from "@core/email/send";
import { db } from "@core/data/db";
import { getMe } from "@core/supabase/server";
import { eventsIcs, type CalendarEvent } from "../domain/calendar-links";

const file = (body: string, type: string, name: string) => new NextResponse(body, { headers: { "Content-Type": `${type}; charset=utf-8`, "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "private, no-store" } });
const signIn = () => NextResponse.json({ error: "Sign in first." }, { status: 401 });

/** One event as a calendar file: its days, and a reminder the day before entries close. */
export async function eventIcsGet(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  if (!(await getMe())) return signIn();
  const { slug } = await params;
  const { sb } = await db();
  const { data } = await sb.from("events").select("id,name,slug,starts_on,ends_on,venue,address,city,state,entries_close_at").eq("slug", slug).maybeSingle();
  if (!data) return new NextResponse("Not found", { status: 404 });
  const e = data as CalendarEvent & { slug: string; venue: string | null; address: string | null; city: string | null; state: string | null; entries_close_at: string | null };
  return file(eventsIcs([{ ...e, place: [e.venue, e.address, e.city, e.state].filter(Boolean).join(", ") || null, url: `${await siteUrl()}/events/${e.slug}`, closes_at: e.entries_close_at }]), "text/calendar", `${e.slug}.ics`);
}
