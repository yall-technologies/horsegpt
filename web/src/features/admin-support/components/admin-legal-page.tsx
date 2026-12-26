import type { Metadata } from "next";
import { EmptyState, ErrorState, PageHeader } from "@core/ui";
import { requireAdmin } from "../server/admin";
import { legalLetters } from "../server/fair-decisions";
import { FilterLinks, NotOnYet } from "./bits";
import { LegalLetterCard } from "./legal-letter-card";

export const adminLegalMetadata: Metadata = { title: "Legal letters" };

export async function AdminLegal({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  await requireAdmin();
  const open = (await searchParams).show !== "finished";
  const letters = await legalLetters(open);
  return (
    <>
      <PageHeader title="Legal letters" sub="Privacy, copyright, correction and parent requests from the public forms." />
      <ul className="notice mb-4 grid gap-1 text-[15px]">
        <li><b>In review</b>: you are working on it. It stays under Open.</li>
        <li><b>Done</b>: it was taken care of. It moves to Finished.</li>
        <li><b>Refused</b>: we will not do it. Write why.</li>
        <li><b>Spam</b>: not a real request.</li>
        <li>Nothing is sent to the person from this page. Answer them from the support mailbox.</li>
      </ul>
      <div className="mb-4">
        <FilterLinks label="Which letters" current={open ? "open" : "finished"}
          items={[{ key: "open", label: "Open", href: "/admin/legal" }, { key: "finished", label: "Finished", href: "/admin/legal?show=finished" }]} />
      </div>
      {letters.state === "error" ? <ErrorState title="Legal letters didn't load" body="Reload the page to try again." />
        : letters.state === "missing" ? <NotOnYet what="The legal letter list" />
        : letters.rows.length === 0 ? <EmptyState icon="shield" title={open ? "No open letters" : "No finished letters"}
            body={open ? "When somebody sends a legal form, it shows up here." : "Letters marked done, refused or spam show up here."} />
        : <ul className="grid gap-3">{letters.rows.map((l) => <li key={l.id}><LegalLetterCard letter={l} open={open} /></li>)}</ul>}
    </>
  );
}
