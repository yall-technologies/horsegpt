import { notFound } from "next/navigation";
import { getTz } from "@core/config/tz";
import { Fold, Part } from "@core/desk/bits";
import { DeskForm } from "@core/desk/desk-form";
import { dayOf } from "@core/desk/days";
import { isId } from "@core/desk/form";
import { Badge } from "@core/ui/badge";
import { ButtonLink } from "@core/ui/button";
import { longDate } from "@/lib/care-dates";
import { autofill } from "../actions/autofill";
import { bookEntries, project } from "../data/books";
import { idList } from "../data/ids";
import { oneRider } from "../data/roster";
import { BOOK_STATES, ENTRY_KINDS } from "../domain/kinds";
import { BookSteps } from "./book-steps";
import { ClubFrame } from "./club-frame";
import { EntryForm } from "./entry-form";
import { EntryList } from "./entry-list";
import { ProjectForm } from "./project-form";

export async function BookPage({ params }: { params: Promise<{ id: string; projectId: string }> }) {
  const { id, projectId } = await params;
  return (
    <ClubFrame id={id} tab="riders" title="Record book">
      {async (club, on) => {
        const book = isId(projectId) ? await project(projectId) : null;
        if (!book || book.group_id !== club.id) notFound();
        const [entries, mine, rider, tz] = await Promise.all([bookEntries(book.id), idList("my_club_riders"), oneRider(club.id, book.rider_id), getTz()]);
        const family = mine.includes(book.rider_id), edit = family && book.status !== "signed";
        return (
          <>
            <Part id="about" title={book.title} action={<Badge tone={book.status === "signed" ? "ok" : "neutral"}>{BOOK_STATES[book.status]}</Badge>}>
              <p>{rider?.name ? `${rider.name}. ` : ""}{longDate(book.from_on)} to {longDate(book.to_on)}.</p>
              {book.status === "signed" && <p>Signed by {book.signed_name ?? "a leader"}{book.signed_at ? ` on ${dayOf(book.signed_at, tz)}` : ""}.</p>}
              {book.leader_note && <p className="notice long-text">Leader&rsquo;s note: {book.leader_note}</p>}
              {!edit && book.goals && <p className="whitespace-pre-wrap long-text">Goals: {book.goals}</p>}
              {!edit && book.story && <p className="whitespace-pre-wrap long-text">{book.story}</p>}
              <ButtonLink href={`/print/club/book/${book.id}`} icon="doc" className="justify-self-start">Print this book</ButtonLink>
            </Part>
            {edit && <Fold title="Add a line" open={entries.state === "ok" && entries.rows.length === 0}><EntryForm rider={book.rider_id} project={book.id} /></Fold>}
            {edit && on.autofill && <DeskForm action={autofill} submit="Bring in what I already logged" variant="secondary" hidden={{ project: book.id }} />}
            {entries.state === "error" && <p role="alert" className="error-box">The lines didn&rsquo;t load. Reload the page to try again.</p>}
            {entries.state === "ok" && entries.rows.length === 0 && <p className="text-muted">No lines yet. Add what you did, your hours and your money.</p>}
            {ENTRY_KINDS.map((k) => {
              const of = entries.rows.filter((e) => e.kind === k.code);
              return of.length === 0 ? null : <Part key={k.code} id={k.code} title={k.name}><EntryList label={k.name} entries={of} canDrop={edit} /></Part>;
            })}
            {edit && <Fold title="Name, goals and story" open><ProjectForm group={club.id} rider={book.rider_id} project={book} canDraft={on.aiBook} /></Fold>}
            <BookSteps book={book} family={family} leads={club.leads} />
          </>
        );
      }}
    </ClubFrame>
  );
}
