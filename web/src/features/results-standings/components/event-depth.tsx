import { count, timeOrScore } from "@/components/results/format";
import { roundsOf, whatItTook, type RoundsTable, type ShowLine } from "../domain/event-depth";

const secs = (t: number | null) => timeOrScore(t, null) ?? "No time";

function Rounds({ t }: { t: RoundsTable }) {
  return (
    <details className="rounded-[16px] border border-line bg-card px-4">
      <summary className="flex min-h-12 cursor-pointer items-center font-semibold long-text">{t.class_name} ({count(t.rows.length)})</summary>
      <div className="overflow-x-auto pb-3" role="region" aria-label={`Rounds in ${t.class_name}`} tabIndex={0}>
        <table className="w-full min-w-max text-[15px]">
          <thead><tr className="border-b border-line text-left text-muted"><th scope="col" className="p-2">Rider and horse</th>{t.rounds.map((r) => <th key={r} scope="col" className="p-2">Round {r}</th>)}<th scope="col" className="p-2">Total</th></tr></thead>
          <tbody>
            {t.rows.map((r, i) => (
              <tr key={i} className="border-b border-line last:border-0">
                <th scope="row" className="p-2 text-left font-semibold">{r.rider ?? r.horse}{r.rider && r.horse ? <span className="block text-[14px] font-normal text-muted">{r.horse}</span> : null}</th>
                {r.times.map((x, k) => <td key={k} className="p-2 num">{secs(x)}</td>)}
                <td className="p-2 font-bold num">{r.total == null ? "No total" : secs(r.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/** What it took to win or get a check at this show, and the rounds added up. */
export function EventDepth({ groups, lines }: { groups: [string, ShowLine[]][]; lines: ShowLine[] }) {
  const took = whatItTook(groups);
  const rounds = roundsOf(lines);
  if (!took.length && !rounds.length) return null;
  return (
    <>
      {took.length > 0 && (
        <section aria-labelledby="took-h" className="grid gap-2">
          <h2 id="took-h">What it took</h2>
          <ul className="divide-y divide-line rounded-[16px] border border-line bg-card" data-testid="what-it-took">
            {took.map((t) => (
              <li key={t.group} className="grid gap-x-4 px-4 py-3 md:grid-cols-[1fr_auto_auto]">
                <span className="font-semibold long-text">{t.group}</span>
                <span><span className="text-muted">To win:</span> <strong className="num">{secs(t.win)}</strong></span>
                <span><span className="text-muted">Last check:</span> <strong className="num">{t.check == null ? "Not listed" : secs(t.check)}</strong></span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {rounds.length > 0 && (
        <section aria-labelledby="rounds-h" className="grid gap-2">
          <h2 id="rounds-h">Rounds added up</h2>
          <p className="text-[15px] text-muted">Our own sum of the round times we hold. The show&apos;s official average can have its own rules.</p>
          {rounds.map((t) => <Rounds key={t.class_name} t={t} />)}
        </section>
      )}
    </>
  );
}
