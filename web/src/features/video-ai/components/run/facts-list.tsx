import type { RunDetail } from "../../domain/run-types";

/** The facts of somebody else's run, to read. */
export function FactsList({ run, patternName, sizeName }: { run: RunDetail; patternName: string; sizeName: string | null }) {
  const facts: [string, string | null][] = [
    ["Rider", run.owner_name], ["Horse", run.horse_name], ["Arena", run.arena], ["Place", run.place], ["Event", run.event_name], ["Ground", run.ground],
    ["Pattern", patternName], ["Pattern size", sizeName], ["Tags", run.tags.join(", ") || null], ["Camera mount", run.with_mount ? "Used" : null],
  ];
  return (
    <dl className="grid gap-1 sm:grid-cols-2">
      {facts.filter((f) => f[1]).map(([k, v]) => <div key={k}><dt className="text-[14px] text-muted">{k}</dt><dd className="font-semibold">{v}</dd></div>)}
    </dl>
  );
}
