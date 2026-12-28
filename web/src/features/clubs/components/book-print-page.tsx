import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/producer/print-button";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { dayOf } from "@core/desk/days";
import { isId } from "@core/desk/form";
import { longDate } from "@/lib/care-dates";
import { bookEntries, project } from "../data/books";
import { ENTRY_KINDS } from "../domain/kinds";
import { PrintLines } from "./print-lines";

/** A record book for paper, with its sign-off. The database hands it only to the family and the leaders. */
export async function BookPrintPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params, book = isId(projectId) ? await project(projectId) : null;
  if (!book) notFound();
  const { sb } = await db();
  const [entries, rider, tz] = await Promise.all([bookEntries(book.id), loadRows<{ first_name: string; last_initial: string | null }>(sb.from("club_riders").select("first_name,last_initial").eq("id", book.rider_id)), getTz()]);
  const who = rider.rows[0];
  return (
    <main id="main" className="mx-auto grid max-w-[900px] gap-4 p-4 print:max-w-none print:p-0">
      <div className="flex flex-wrap items-center gap-4 print:hidden"><Link href={`/clubs/${book.group_id}/books/${book.id}`} className="inline-flex min-h-12 items-center underline">Back to the book</Link><PrintButton /></div>
      <h1>Record book</h1>
      <p className="long-text"><strong>{book.title}</strong>{who ? `, ${who.first_name}${who.last_initial ? ` ${who.last_initial}.` : ""}` : ""}<br />{longDate(book.from_on)} to {longDate(book.to_on)}</p>
      {book.goals && <section><h2>Goals</h2><p className="whitespace-pre-wrap long-text">{book.goals}</p></section>}
      {book.story && <section><h2>Story</h2><p className="whitespace-pre-wrap long-text">{book.story}</p></section>}
      {entries.state === "error" ? <p role="alert" className="error-box">The lines didn&rsquo;t load. Reload before you print.</p>
        : ENTRY_KINDS.map((k) => <PrintLines key={k.code} title={k.name} rows={entries.rows.filter((e) => e.kind === k.code)} />)}
      <section className="grid gap-2 border-t-2 border-ink pt-3">
        <h2>Sign-off</h2>
        {book.status === "signed" ? <p>Signed by {book.signed_name ?? "a leader"}{book.signed_at ? ` on ${dayOf(book.signed_at, tz)}` : ""}.</p>
          : <><p>Not signed yet.</p><p className="pt-8">Leader: ______________________ Date: __________</p></>}
      </section>
    </main>
  );
}
