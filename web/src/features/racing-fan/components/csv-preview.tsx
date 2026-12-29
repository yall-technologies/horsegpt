import type { CsvResult } from "../domain/race-csv";

/** What was read from the typed, pasted or filed horses, before saving. */
export function CsvPreview({ read }: { read: CsvResult }) {
  return (
    <div className="rounded-[12px] border border-line bg-side p-3 text-[15px]" aria-live="polite">
      <p className="font-semibold">{read.entries.length} {read.entries.length === 1 ? "horse" : "horses"} read</p>
      {read.entries.length > 0 && <p className="text-muted long-text">{read.entries.map((e) => `${e.programNo} ${e.horseName}`).join(" · ")}</p>}
      {read.problems.length > 0 && <ul className="mt-1 list-disc pl-5">{read.problems.map((p) => <li key={p} className="long-text">{p}</li>)}</ul>}
    </div>
  );
}
