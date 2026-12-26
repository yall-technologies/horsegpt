import Link from "next/link";
import { longDate } from "@/lib/care-dates";
import type { Rig, RigCheck, RigFacts } from "../data/rigs";
import { current, dueState } from "../domain/upkeep";
import { checkName, rigTypeWord } from "../services/rig-words";
import { DueBadge } from "./rig-due-badge";

export function RigCard({ rig, facts, checks, today, soonDays }: { rig: Rig; facts?: RigFacts; checks: RigCheck[] | null; today: string; soonDays: number }) {
  const due = current(checks ?? []).map((c) => ({ ...c, state: dueState(c.due_on, today, soonDays) })).filter((c) => c.state === "late" || c.state === "soon");
  return (
    <Link href={`/travel/rigs/${rig.id}`} className="grid content-start gap-2 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-soft hover:text-ink">
      <h2 className="long-text text-[19px]">{rig.name}</h2>
      <p className="text-[15px] text-muted">{[rigTypeWord(rig.kind, facts?.rig_type), facts?.plate ? `Plate ${facts.plate}` : null].filter(Boolean).join(" · ")}</p>
      {due.length > 0 && (
        <ul className="grid gap-1">
          {due.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-2 text-[15px]">
              <DueBadge state={c.state} /><span>{checkName(c)}, {longDate(c.due_on!)}</span>
            </li>
          ))}
        </ul>
      )}
    </Link>
  );
}
