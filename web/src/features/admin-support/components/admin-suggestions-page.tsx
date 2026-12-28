import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink, Card, EmptyState, ErrorState, PageHeader } from "@core/ui";
import { isId } from "../domain/suggestion-answer";
import { isSuggestionStatus, SUGGESTION_STATUSES } from "../domain/suggestion-board";
import { requireAdmin } from "../server/admin";
import { suggestionBoard } from "../server/suggestions";
import { day, FilterLinks, NotOnYet, Section } from "./bits";
import { SuggestionAnswerForm } from "./suggestion-answer-form";
import { SuggestionCard } from "./suggestion-card";

export const adminSuggestionsMetadata: Metadata = { title: "Suggestions" };

export async function AdminSuggestions({ searchParams }: { searchParams: Promise<{ status?: string; answer?: string }> }) {
  await requireAdmin();
  const { status: raw = "", answer = "" } = await searchParams;
  const status = isSuggestionStatus(raw) ? raw : "all";
  const res = await suggestionBoard();
  const rows = status === "all" ? res.rows : res.rows.filter((r) => r.status === status);
  const tabs = [["all", "All"] as const, ...SUGGESTION_STATUSES].map(([k, label]) => ({ key: k, label, href: `?status=${k}` }));
  return (
    <>
      <PageHeader title="Suggestions" sub="What members asked for, most wanted first. Answer each one with a reason; it goes in the log." />
      {res.state === "error" ? <ErrorState title="Suggestions didn't load" body="Reload the page to try again." />
        : res.state === "missing" ? <NotOnYet what="Suggestions" />
        : (
          <>
            {isId(answer) && (
              <Section id="answer" title="Answer" action={<Link href={`?status=${status}`} className="inline-flex min-h-11 items-center font-semibold">Close</Link>}>
                <Card><SuggestionAnswerForm key={answer} id={answer} row={res.rows.find((r) => r.id === answer)} all={res.rows} /></Card>
              </Section>
            )}
            <div className="mb-3"><FilterLinks label="Suggestion status" current={status} items={tabs} /></div>
            {rows.length === 0 ? <EmptyState icon="chat" title="No suggestions here" body="When members send ideas, they show up here." />
              : (
                <ul className="grid gap-3">
                  {rows.map((r) => (
                    <li key={r.id}>
                      <SuggestionCard row={r} who={<>{r.author_name ?? "A member"} · sent {day(r.created_at)} · people who voted: {r.voters} · repeats joined: {r.repeats}</>}>
                        <ButtonLink href={`?status=${status}&answer=${r.id}#answer`} size="sm" className="justify-self-start">Answer</ButtonLink>
                      </SuggestionCard>
                    </li>
                  ))}
                </ul>
              )}
          </>
        )}
    </>
  );
}
