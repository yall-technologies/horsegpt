import { scoreVsJudges } from "@/lib/groups-core";
import { ordinal } from "@/lib/social-core";
import type { Run } from "../data/fan";
import { ScoreForm } from "./fan-forms";

/** One run to score, with the judges' score once it posts. */
export function FanRun({ run: r }: { run: Run }) {
  const vs = scoreVsJudges(r.my_score, r.official_score);
  const horse = r.horse_name ?? "this run";
  return (
    <li className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
      <div className="flex flex-wrap items-baseline gap-2">
        {r.run_order && <span className="text-[14px] text-muted">Run {r.run_order}</span>}
        <p className="font-semibold">{horse}</p>
        {r.rider_name && <p className="text-muted">{r.rider_name}</p>}
      </div>
      <dl className="flex flex-wrap gap-x-6 gap-y-1 text-[15px]">
        <div><dt className="inline text-muted">Judges: </dt><dd className="inline font-semibold">{r.official ? r.official_score : "Not posted yet"}</dd></div>
        {r.place && <div><dt className="inline text-muted">Place: </dt><dd className="inline font-semibold">{ordinal(r.place)}</dd></div>}
        {r.fan_avg != null && <div><dt className="inline text-muted">Fans ({r.fans}): </dt><dd className="inline font-semibold">{r.fan_avg}</dd></div>}
        {r.my_score != null && <div><dt className="inline text-muted">You: </dt><dd className="inline font-semibold">{r.my_score}</dd></div>}
      </dl>
      {vs && <p role="status" className="rounded-[12px] bg-side px-3 py-2 font-semibold">{vs}</p>}
      {!(r.official && r.my_score != null) && <ScoreForm run={r.result_id} horse={horse} current={r.my_score} />}
    </li>
  );
}
