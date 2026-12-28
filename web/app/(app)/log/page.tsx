import type { Metadata } from "next";
import { ConfirmCard } from "@/components/quick-log/confirm-card";
import { QuickLogBox } from "@/components/quick-log/quick-log-box";
import { TzCookie } from "@/components/care/tz-cookie";
import { ButtonLink, PageHeader } from "@core/ui";
import { parseFor } from "@/lib/data/quick-log";
import { cardFor } from "@/lib/quick-log";

export const metadata: Metadata = { title: "Quick log" };

// /log?q=<sentence>[&horse=<id>]: reads the sentence and shows one confirm card. Nothing is saved until the member taps Save,
// so chat and the Quick log boxes can both link here.
export default async function LogPage({ searchParams }: { searchParams: Promise<{ q?: string; horse?: string }> }) {
  const sp = await searchParams;
  const q = String(sp.q ?? "").slice(0, 600);
  const horse = /^[0-9a-f-]{36}$/i.test(sp.horse ?? "") ? sp.horse! : null;
  const parsed = q.trim() ? await parseFor(q, horse) : null;
  return (
    <>
      {parsed && <TzCookie current={parsed.ctx.tz} />}
      <PageHeader title="Quick log" sub="Say it in one sentence. Check the card, then save." />
      <div className="grid max-w-2xl gap-4">
        <QuickLogBox key={q} horseId={horse} defaultValue={q} autoFocus={!q} />
        {parsed && (parsed.result.ok ? (
          <ConfirmCard key={`card:${q}`} q={q} horseId={horse} card={cardFor(parsed.result.draft, parsed.ctx.today)} notes={parsed.result.notes} />
        ) : (
          <section aria-label="Not understood" className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
            <p role="alert" className="font-semibold">{parsed.result.message}</p>
            {/* 1.18: plain speech the quick reader can't parse goes to the AI, which knows his horses and can log it (he checks first). */}
            {parsed.result.reason === "unclear" && (
              <ButtonLink href={`/chat?q=${encodeURIComponent(`Log this for me: ${q}`)}`} variant="primary" icon="chat" className="justify-self-start">Have the AI log it</ButtonLink>
            )}
            {parsed.result.fixHref && <ButtonLink href={parsed.result.fixHref} variant="primary" className="justify-self-start">{parsed.result.fixLabel ?? "Fix this"}</ButtonLink>}
            {parsed.result.reason === "unclear" || parsed.result.reason === "empty" || parsed.result.reason === "bad_number" ? (
              <ul className="grid gap-1 text-[16px] text-muted">{parsed.result.examples.map((e) => <li key={e}>{e}</li>)}</ul>
            ) : null}
          </section>
        ))}
      </div>
    </>
  );
}
