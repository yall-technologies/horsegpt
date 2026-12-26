import type { Metadata } from "next";
import { memberNames, requireAdmin } from "../server/admin";
import { listKnowledge } from "../server/admin-quality";
import { Badge, Card, EmptyState, ErrorState, PageHeader } from "@core/ui";
import { NotOnYet, day } from "./bits";
import { EmptySearches } from "./empty-searches";
import { ConfirmButton } from "@core/ui/confirm-button";
import { buttonClass } from "@core/ui/button";
import { BookForm } from "./book-form";
import { removeKnowledgeAction } from "../services/remove-knowledge-action";

export const metadata: Metadata = { title: "Knowledge sources (admin)" };
const KIND: Record<string, string> = { rulebook: "Rulebook", results: "Results file", other: "Other" };

export async function Knowledge() {
  await requireAdmin();
  const res = await listKnowledge();
  const names = await memberNames(res.rows.map((r) => r.added_by));
  return (
    <>
      <PageHeader title="Knowledge sources" sub="Rulebooks and results files the chat can quote and cite. Removing one stops the chat from using it at once." />
      {(res.state === "ok") && <BookForm held={res.rows.filter((r) => r.kind === "rulebook" && !r.in_force_to).map((r) => ({ id: r.id, title: r.title }))} />}
      {res.state === "error" ? <ErrorState title="Sources didn't load" body="Reload the page to try again." />
        : res.state === "missing" ? <NotOnYet what="Knowledge search" />
        : res.rows.length === 0 ? <EmptyState icon="database" title="No sources loaded yet" body="Until a rulebook is added, the chat answers rule questions from web pages." />
        : (
          <ul className="grid gap-3">
            {res.rows.map((s) => {
              const parts = s.knowledge_chunks?.[0]?.count ?? null;
              const who = s.added_by ? names.get(s.added_by)?.name : null;
              return (
                <li key={s.id}>
                  <Card className="flex flex-wrap items-start gap-3">
                    <div className="grid min-w-0 flex-1 basis-72 gap-1">
                      <div className="flex flex-wrap items-center gap-2"><Badge>{KIND[s.kind] ?? s.kind}</Badge>{s.in_force_to && <Badge>Replaced, no longer read</Badge>}{s.year && <span className="text-[14px] text-muted tabular-nums">{s.year}</span>}</div>
                      <h2 className="text-[17px] long-text"><a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a></h2>
                      <p className="text-[15px] text-muted">
                        {s.publisher ?? "Publisher not given"}{parts != null && <> · <span className="tabular-nums">{parts.toLocaleString("en-US")}</span> searchable parts</>}
                        {" "}· added <span className="tabular-nums">{day(s.created_at)}</span>{who ? ` by ${who}` : s.added_by ? "" : " at setup"}
                      </p>
                    </div>
                    <form action={removeKnowledgeAction}>
                      <input type="hidden" name="id" value={s.id} />
                      <ConfirmButton label="Remove" confirmLabel="Tap again: the chat stops citing it" className={buttonClass("danger", "sm")} />
                    </form>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      <div className="mt-8"><EmptySearches /></div>
    </>
  );
}
