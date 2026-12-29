import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { classById, drawList, eventForOffice } from "@/lib/data/producer";
import { safeTz } from "@/lib/care-dates";
import { eventDates, whenIn } from "@/lib/producer-core";
import { getTz } from "@core/config/tz";
import { DrawTable } from "@/app/(app)/producer/events/[id]/_sections/draw-table";
import { PrintButton } from "@/components/producer/print-button";

export const metadata: Metadata = { title: "Draw" };

// Print-friendly order of go (no app frame), for the office wall and the announcer.
export default async function PrintDrawPage({ params }: { params: Promise<{ classId: string }> }) {
  if (!(await getMe())) redirect("/sign-in");
  const { classId } = await params;
  const k = await classById(classId);
  if (!k) notFound();
  const [a, list, myTz] = await Promise.all([eventForOffice(k.event_id), drawList(classId), getTz()]);
  if (!a || a === "error") notFound();
  const tz = safeTz(a.event.timezone ?? myTz);
  return (
    <main id="main" className="mx-auto grid max-w-[900px] gap-4 bg-white p-6 text-ink print:p-0">
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <Link href={`/producer/events/${a.event.id}?tab=draw`} className="underline">Back to the event</Link>
        <PrintButton />
      </div>
      <header>
        <h1>{k.name}: order of go</h1>
        <p>{a.event.name} · {eventDates(a.event.starts_on, a.event.ends_on)}{k.starts_at ? ` · starts ${whenIn(k.starts_at, tz)}` : ""}</p>
      </header>
      {list.state === "ok" && list.rows.length ? <DrawTable rows={list.rows} tz={tz} caption={`Order of go for ${k.name}`} /> : <p>This class hasn&apos;t been drawn yet.</p>}
    </main>
  );
}
