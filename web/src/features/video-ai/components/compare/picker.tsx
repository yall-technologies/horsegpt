import { Field, Select } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import type { RunCard } from "../../domain/run-types";
import { runLabel } from "./label";

/** A plain form that puts the two chosen runs in the page's address. */
export function RunPicker({ runs, a, b }: { runs: RunCard[]; a: RunCard | null; b: RunCard | null }) {
  const options = [...new Map([a, b, ...runs].flatMap((r) => (r?.video_path ? [[r.log_id, r] as const] : []))).values()];
  if (options.length < 2) {
    return <EmptyState icon="video" title="You need two runs with video" body="Time and save another run, then come back to compare them." action={{ label: "Time a run from video", href: "/video/run-clock" }} />;
  }
  const first = a?.log_id ?? options.find((r) => r.log_id !== b?.log_id)?.log_id;
  const second = b?.log_id ?? options.find((r) => r.log_id !== first)?.log_id;
  return (
    <form method="get" action="/video/compare" className="grid gap-4 rounded-[16px] border border-line bg-card p-4">
      {([["a", "First run", first], ["b", "Second run", second]] as const).map(([name, label, value]) => (
        <Field key={name} label={label} htmlFor={`compare-${name}`}>
          <Select id={`compare-${name}`} name={name} defaultValue={value}>
            {options.map((r) => <option key={r.log_id} value={r.log_id}>{runLabel(r)}</option>)}
          </Select>
        </Field>
      ))}
      <div><Button type="submit" variant="primary">Compare these runs</Button></div>
    </form>
  );
}
