import { Icon } from "@core/ui/icons";
import { readyFor } from "../domain/ready";
import type { Loaded } from "@core/data/db";
import type { Use } from "../domain/types";
import type { RestRules } from "@/lib/stock-use";
import type { OnJob } from "./job-animals";

// Animals on the job that are over their limit, due a rest or marked resting.
export function JobWarnings({ list, use, today, rules }: { list: OnJob[]; use: Loaded<Use>; today: string; rules: RestRules }) {
  if (use.failed) return <p className="mt-4 text-muted">Recent runs can&apos;t be read right now, so rest warnings are not shown.</p>;
  const warned = list.flatMap(({ animal, row, tag }) => {
    if (!animal) return [];
    const texts = readyFor(animal, use.rows.filter((u) => u.stock_id === row.stock_id), [], today, rules).warnings.map((w) => w.text);
    if (animal.status === "resting") texts.unshift("Marked as resting.");
    return texts.length ? [{ id: row.stock_id, tag, words: texts.join(" ") }] : [];
  });
  if (!warned.length) return null;
  return (
    <div className="mt-4 grid gap-1 rounded-[12px] border border-gold-line bg-gold-soft p-4 text-gold-ink">
      <h2 className="flex items-center gap-2 text-[17px]"><Icon name="alert" />Check these before they go</h2>
      <ul className="grid gap-1">{warned.map((w) => <li key={w.id} className="long-text"><span className="font-semibold">{`Tag ${w.tag}: `}</span>{w.words}</li>)}</ul>
    </div>
  );
}
