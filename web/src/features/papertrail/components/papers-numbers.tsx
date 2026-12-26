import { whenWords } from "@core/admin/when";
import type { PapersOverview } from "../server/read-papers";

/** How the reader is doing, as labels and numbers. */
export function PapersNumbers({ overview }: { overview: PapersOverview | undefined }) {
  if (!overview) return <p role="alert" className="error-box">These numbers couldn&rsquo;t load.</p>;
  const lines: [string, string | number][] = [
    ["Waiting to be read", overview.waiting],
    ["Oldest one waiting since", overview.oldest_waiting ? whenWords(overview.oldest_waiting) : "None waiting"],
    ["Being read now", overview.reading],
    ["Stuck", overview.stuck],
    ["Waiting for a person to check", overview.to_check],
    ["Read in the last 7 days", overview.read_7d],
    ["Failed in the last 7 days", overview.failed_7d],
    ["Fixed by a person in the last 7 days", overview.fixed_7d],
  ];
  return (
    <dl className="grid gap-1 rounded-[12px] border border-line p-3">
      {lines.map(([label, value]) => (
        <div key={label} className="flex flex-wrap justify-between gap-2">
          <dt>{label}</dt>
          <dd className="font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
