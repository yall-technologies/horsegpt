import Link from "next/link";
import type { Metadata } from "next";
import { EmptyState, Icon } from "@core/ui";
import { isUuid } from "../domain/is-uuid";
import { callState } from "../services/call-state";
import { callRecap } from "../services/call-recap";
import { callRecapStatus } from "../services/call-recap-status";
import { MakeRecapForm } from "./make-recap-form";

export const recapMetadata: Metadata = { title: "Call recap" };

// /messages/call/[id]/recap: the summary, to-dos and words of a call everyone agreed to recap. People on the call only.
export async function RecapPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [s, recap, status] = isUuid(id) ? await Promise.all([callState(id), callRecap(id), callRecapStatus(id)]) : [null, null, null];
  if (!s || !status) return <EmptyState icon="speaker" title="This recap isn't here" body="Only people who were on the call can see its recap." action={{ label: "Back to messages", href: "/messages" }} />;
  return (
    <div className="mx-auto grid max-w-[760px] gap-4">
      <Link href={`/messages/${s.threadId}`} className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Back to the conversation</Link>
      <h1 className="text-[24px]">Call recap</h1>
      {recap ? (
        <>
          <p className="long-text">{recap.summary}</p>
          {recap.todos.length > 0 && (
            <section className="grid gap-2" aria-label="To-dos">
              <h2 className="text-[18px]">To-dos</h2>
              <ul className="grid gap-2">
                {recap.todos.map((t, i) => (
                  <li key={i} className="rounded-[12px] border border-line bg-card px-4 py-3">
                    <span className="font-semibold">{t.text}</span>
                    {(t.who || t.when) && <span className="block text-[14px] text-muted">{[t.who, t.when].filter(Boolean).join(" · ")}</span>}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <details className="rounded-[14px] border border-line bg-card px-4">
            <summary className="flex min-h-12 cursor-pointer items-center font-semibold">What was said</summary>
            <p className="whitespace-pre-line pb-3 text-[15px]">{recap.transcript}</p>
          </details>
        </>
      ) : status.ready && s.ended ? <MakeRecapForm callId={id} />
        : <EmptyState icon="speaker" title="No recap for this call" body={s.ended ? "A recap is made only when everyone on the call says yes during the call." : "Say yes to a recap on the call screen. It starts when everyone has."} />}
    </div>
  );
}
