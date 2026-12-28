import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PrintButton } from "@/components/producer/print-button";
import { eventForOffice } from "@/lib/data/producer";
import { eventDates } from "@/lib/producer-core";
import { getMe } from "@core/supabase/server";
import { thanksNotes } from "../data/thanks-notes";

export const thanksPrintMetadata: Metadata = { title: "Thank-you notes" };

// A clean sheet to hand sponsors and staff. Hidden notes are left out.
export async function ThanksPrintPage({ params }: { params: Promise<{ eventId: string }> }) {
  if (!(await getMe())) redirect("/sign-in");
  const { eventId } = await params;
  const a = await eventForOffice(eventId);
  if (!a || a === "error" || !a.canRun) notFound();
  const notes = await thanksNotes(a.event.id);
  const shown = notes.rows.filter((n) => !n.hidden);
  return (
    <main id="main" className="mx-auto grid max-w-[800px] gap-4 bg-white p-6 text-ink print:p-0">
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <Link href={`/producer/events/${a.event.id}`} className="inline-flex min-h-11 items-center underline">Back to the event</Link>
        <PrintButton />
      </div>
      <header>
        <h1>Thank-you notes</h1>
        <p>{a.event.name} · {eventDates(a.event.starts_on, a.event.ends_on)}</p>
      </header>
      {notes.failed ? <p role="alert">The notes can&apos;t be read right now.</p> : !shown.length ? <p>No notes yet.</p> : (
        <ul className="grid gap-4">
          {shown.map((n) => (
            <li key={n.id} className="break-inside-avoid border-t border-line pt-3">
              <p className="whitespace-pre-line text-[18px] long-text">{n.body}</p>
              <p className="text-muted">{n.who ?? "A member"}</p>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
