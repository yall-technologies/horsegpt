import Link from "next/link";
import { longDate, ymdIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { Badge } from "@core/ui/badge";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { myAsks, type Ask } from "../data/asks";
import { accessDays } from "../data/numbers";
import { ASK_REASONS, STATUS_WORDS } from "../domain/asks";
import { AnswerForm } from "./answer-form";

const TONE = { waiting: "warn", yes: "ok", no: "neutral" } as const;

/** Who asked to see your horses' health records, and what you asked others for. */
export async function AsksPage() {
  const [asks, tz, choices] = await Promise.all([myAsks(), getTz(), accessDays()]);
  const toAnswer = asks.rows.filter((a) => !a.mine && a.status === "waiting"), answered = asks.rows.filter((a) => !a.mine && a.status !== "waiting"), sent = asks.rows.filter((a) => a.mine);
  const when = (a: Ask) => longDate(ymdIn(a.at, tz));
  return (
    <>
      <p className="mb-1"><Link href="/health">Back to Health</Link></p>
      <PageHeader title="Asks to see health records" sub="Nobody sees a private record until its owner says yes, and every yes ends by itself." />
      {asks.failed ? <ErrorState title="The asks didn't load." body="Check your signal and reload the page." />
        : !asks.rows.length ? <EmptyState icon="shield" title="Nobody has asked" body="When somebody asks to see one of your horses' records, you say yes or no here." />
        : (
          <div className="grid max-w-4xl gap-8">
            {toAnswer.length > 0 && (
              <section aria-labelledby="h-answer" className="grid gap-3">
                <h2 id="h-answer">Your answer</h2>
                <ul className="grid gap-3 md:grid-cols-2">
                  {toAnswer.map((a) => (
                    <li key={a.id} className="grid content-start gap-3 rounded-[16px] border border-line bg-card p-4">
                      <div><h3 className="text-[18px] long-text">{a.asker}</h3><p className="long-text">Wants to see <span className="font-semibold">{a.horse}</span>&apos;s records. {ASK_REASONS[a.why].owner}. Asked {when(a)}.</p></div>
                      <p className="text-[15px] text-muted">They&apos;d see vet visits, shots, medicine and papers. Never what you paid, and never a record you marked only for you.</p>
                      <AnswerForm id={a.id} animalId={a.animalId} choices={choices} asker={a.asker} />
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <AskTable id="h-sent" title="You asked" rows={sent} words={(a) => `${a.horse}, ${when(a)}`} />
            <AskTable id="h-done" title="Answered" rows={answered} words={(a) => `${a.asker} for ${a.horse}, ${when(a)}`} said={{ waiting: "Waiting", yes: "You said yes", no: "You said no" }} />
          </div>
        )}
    </>
  );
}

function AskTable({ id, title, rows, words, said = STATUS_WORDS }: { id: string; title: string; rows: Ask[]; words: (a: Ask) => string; said?: typeof STATUS_WORDS }) {
  if (!rows.length) return null;
  return (
    <section aria-labelledby={id} className="grid gap-3">
      <h2 id={id}>{title}</h2>
      <ul className="overflow-hidden rounded-[16px] border border-line bg-card">
        {rows.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3 last:border-b-0">
            <span className="min-w-0 flex-1 long-text">{a.mine && a.status === "yes" ? <Link href={`/care/${a.animalId}`}>{words(a)}</Link> : words(a)}</span><Badge tone={TONE[a.status]}>{said[a.status]}</Badge>
          </li>
        ))}
      </ul>
    </section>
  );
}
