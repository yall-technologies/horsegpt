import type { Metadata } from "next";
import Link from "next/link";
import { AgentCard } from "./agent-card";
import { AiNotes } from "./ai-notes";
import { EmptyState, ErrorState, PageHeader } from "@core/ui";
import { listLog } from "../services/list-log";
import { NEVER } from "../domain/agent-policy";

export const aiActivityMetadata: Metadata = { title: "AI activity" };

// The member's own log of everything their AI did or asked to do, newest first, with Undo / Confirm.
export async function AgentActivityPage() {
  const { rows, failed } = await listLog(100);
  const waiting = rows.filter((r) => r.status === "pending");
  const rest = rows.filter((r) => r.status !== "pending");
  return (
    <>
      <PageHeader title="AI activity"
        sub={<>Everything HorseGPT&apos;s AI did for you. Private records save with an Undo. Anything that sends, spends, posts publicly or deletes waits for your Confirm. <Link href="/chat">Ask in chat</Link> to have it do more.</>} />
      <div className="grid max-w-2xl gap-6">
        {failed ? <ErrorState title="Your AI activity didn't load." body="It may be a weak signal. Reload the page to try again." />
          : rows.length === 0 ? <EmptyState icon="chat" title="Nothing yet" body={'Try asking in chat: "Add my mare Dobe, 2016 sorrel, and log her Coggins today."'} action={{ label: "Open chat", href: "/chat" }} />
          : <>
            {waiting.length > 0 && (
              <section aria-labelledby="h-wait" className="grid gap-2">
                <h2 id="h-wait">Waiting for you</h2>
                {waiting.map((r) => <AgentCard key={r.id} id={r.id} label={r.summary} initial={r} />)}
              </section>
            )}
            <section aria-labelledby="h-done" className="grid gap-2">
              <h2 id="h-done">Done</h2>
              {rest.map((r) => <AgentCard key={r.id} id={r.id} label={r.summary} initial={r} />)}
            </section>
          </>}
        <AiNotes />
        <p className="text-[14px] text-muted">The AI never: {NEVER.join("; ")}.</p>
      </div>
    </>
  );
}
