import { longDate } from "@/lib/care-dates";
import type { NotesAnswer } from "../../domain/run-notes";

function Lines({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return <div><h4 className="font-semibold">{title}</h4><ul className="list-disc pl-5">{items.map((s, i) => <li key={i}>{s}</li>)}</ul></div>;
}

/** One saved set of AI notes. */
export function NoteCard({ answer, at }: { answer: NotesAnswer; at: string }) {
  return (
    <article className="grid gap-2 rounded-[14px] border border-line bg-card p-3">
      <p className="text-[14px] text-muted">Asked {longDate(at.slice(0, "YYYY-MM-DD".length))}</p>
      <p>{answer.summary}</p>
      <Lines title="What went well" items={answer.went_well} />
      <Lines title="Work on" items={answer.work_on.map((w) => `${w.title}: ${w.why} Try: ${w.drill}`)} />
      <Lines title="Measure next" items={answer.measure_next} />
    </article>
  );
}
