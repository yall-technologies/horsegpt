import type { Metadata } from "next";
import { EmptyState, ErrorState, PageHeader } from "@core/ui";
import { BOARD_VIEWS, boardView, rowsForView } from "../domain/suggestion-board";
import { suggestionBoard } from "../server/suggestions";
import { FilterLinks, NotOnYet } from "./bits";
import { SuggestionCard } from "./suggestion-card";
import { SuggestionSendForm } from "./suggestion-send-form";
import { SuggestionVote } from "./suggestion-vote";

export const suggestionBoardMetadata: Metadata = { title: "Suggestions" };

export async function SuggestionBoard({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const view = boardView((await searchParams).show);
  const res = await suggestionBoard(view === "mine");
  const rows = rowsForView(res.rows, view);
  return (
    <div className="mx-auto max-w-[760px]">
      <PageHeader title="Suggestions" sub="Tell us what HorseGPT should do next, and vote up the ideas you want." />
      {res.state === "error" ? <ErrorState title="Suggestions didn't load" body="Reload the page to try again." />
        : res.state === "missing" ? <NotOnYet what="Suggestions" body="Check back later." />
        : (
          <>
            <SuggestionSendForm />
            <div className="mb-3"><FilterLinks label="Which suggestions" current={view} items={BOARD_VIEWS.map(([k, label]) => ({ key: k, label, href: `?show=${k}` }))} /></div>
            {rows.length === 0 ? <EmptyState icon="chat" title="Nothing here yet"
              body={view === "mine" ? "Suggestions you send show up here." : view === "top" || view === "new" ? "Yours could be the first." : "Suggestions move here as we work on them."} />
              : (
                <ul className="grid gap-3">
                  {rows.map((r) => (
                    <li key={r.id}>
                      <SuggestionCard row={r} who={r.mine ? "You" : r.author_name ? <span data-no-translate>{r.author_name}</span> : "A member"}>
                        <SuggestionVote id={r.id} voted={r.my_vote === 1} />
                      </SuggestionCard>
                    </li>
                  ))}
                </ul>
              )}
          </>
        )}
    </div>
  );
}
