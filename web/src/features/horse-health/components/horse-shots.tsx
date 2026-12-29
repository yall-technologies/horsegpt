import Link from "next/link";
import { longDate } from "@/lib/care-dates";
import type { HorseShots } from "@/lib/shots-view";
import { Badge } from "@core/ui/badge";
import { CogginsLine } from "./coggins-line";
import { DewormLine } from "./deworm-line";

const TONE = { never: "neutral", overdue: "danger", soon: "warn", ok: "ok" } as const;
const WORD = { never: "Not on file", overdue: "Overdue", soon: "Due soon", ok: "Up to date" } as const;

/** One horse's vaccines, Coggins and deworming, with what's due next. */
export function HorseShotsCard({ name, shots }: { name: string; shots: HorseShots }) {
  const shown = shots.vaccines.filter((v) => v.vaccine.core || v.lastOn), id = `h-${shots.horseId}`;
  return (
    <section aria-labelledby={id} className="grid gap-4 rounded-[16px] border border-line bg-card p-4 md:p-5">
      <h2 id={id}>{name}</h2>
      <div>
        <h3 className="mb-2 text-[17px]">Vaccines</h3>
        <ul className="grid gap-2">
          {shown.map((v) => (
            <li key={v.vaccine.key} className="flex flex-wrap items-center gap-2 rounded-[10px] border border-line px-3 py-2">
              <span className="min-w-0 flex-1 text-[16px] long-text"><span className="font-semibold">{v.vaccine.name}</span>{v.vaccine.core ? "" : " (risk-based)"}
                <span className="block text-[15px] text-muted">{v.lastOn ? <>Last given {longDate(v.lastOn)}{v.dueOn && <>, next {longDate(v.dueOn)}</>}</> : v.vaccine.series}</span></span>
              <Badge tone={TONE[v.state]}>{WORD[v.state]}</Badge>
            </li>
          ))}
        </ul>
      </div>
      <div className="grid gap-2">
        <h3 className="text-[17px]">Coggins test</h3><CogginsLine coggins={shots.coggins} />
        <p className="flex flex-wrap gap-x-4 gap-y-1">{[["Scan a Coggins", `/health/coggins?horse=${shots.horseId}`], ["All papers", `/health/papers/${shots.horseId}`]].map(([word, href]) => <Link key={word} href={href ?? ""} className="font-semibold text-teal-dark underline underline-offset-4">{word}</Link>)}</p>
      </div>
      <div className="grid gap-2"><h3 className="text-[17px]">Deworming</h3><DewormLine shots={shots} /></div>
    </section>
  );
}
