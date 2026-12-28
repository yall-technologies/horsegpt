import type { Metadata } from "next";
import { ButtonLink, EmptyState, ErrorState, PageHeader } from "@core/ui";
import { deskChoice } from "../domain/desk-view";
import { FEEDBACK_PREFIX, isFeedbackSubject } from "../domain/feedback-core";
import { requireAdmin } from "../server/admin";
import { DESK_PAGE, deskList } from "../server/support-desk";
import { NotOnYet } from "./bits";
import { DeskCard } from "./desk-card";
import { DeskFilters } from "./desk-filters";
import { DeskNumbersStrip } from "./desk-numbers";

export const metadata: Metadata = { title: "Support (admin)" };

export async function AdminSupport({ searchParams }: { searchParams: Promise<{ status?: string; who?: string; q?: string; days?: string }> }) {
  await requireAdmin();
  const choice = deskChoice(await searchParams);
  const feedback = choice.tab === "feedback";
  const res = await deskList(feedback || choice.tab === "all" ? null : choice.tab, choice.who === "all" ? null : choice.who,
    choice.q || (feedback ? FEEDBACK_PREFIX : null));
  const rows = feedback ? res.rows.filter((t) => isFeedbackSubject(t.subject)) : res.rows;
  return (
    <>
      <PageHeader title="Support" sub="Messages from the contact form. A copy of each also goes to support@horsegpt.com." />
      <div className="mb-4 flex flex-wrap gap-2">
        <ButtonLink href="/admin/support-replies" size="sm" icon="copy">Ready-made replies</ButtonLink>
        <ButtonLink href="/admin/support-sorting" size="sm">Ticket sorting</ButtonLink>
      </div>
      <DeskNumbersStrip choice={choice} />
      <DeskFilters choice={choice} />
      {res.state === "error" ? <ErrorState title="Tickets didn't load" body="Reload the page to try again." />
        : res.state === "missing" ? <NotOnYet what="The support desk" body={<>Until it is, members email <a href="mailto:support@horsegpt.com">support@horsegpt.com</a> and you answer from the mailbox.</>} />
        : rows.length === 0 ? <EmptyState icon="chat" title={choice.q ? "Nothing matches that search" : "No tickets here"}
            body={choice.q ? "Try fewer words, or pick the All tab." : feedback ? "Notes from the Send feedback button in a test build show up here." : "New messages from the contact form show up here. Try another tab or filter."} />
        : (
          <>
            <ul className="grid gap-2" aria-label="Tickets: late first, then urgent">{rows.map((t) => <DeskCard key={t.id} t={t} />)}</ul>
            {res.rows.length === DESK_PAGE && <p className="mt-3 text-[15px] text-muted">Only the first {DESK_PAGE} are shown. Search to find others.</p>}
          </>
        )}
    </>
  );
}
