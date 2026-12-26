import { fmtDay } from "@/lib/care-dates";
import { showCode, type Paper } from "../domain/papers";

/** Papers that no longer count. */
export function PaperOlder({ papers }: { papers: Paper[] }) {
  return papers.length > 0 && (
    <section aria-labelledby="older-papers" className="grid gap-3"><h2 id="older-papers">Older papers</h2>
      <ul className="divide-y divide-line rounded-[16px] border border-line bg-card" data-testid="older-papers">
        {papers.map((p) => <li key={p.id} className="px-4 py-3"><span className="font-semibold">{fmtDay(p.created_at)}</span> <span className="tabular-nums long-text">{showCode(p.code)}</span>
          <span className="block text-muted">{p.stopped_at ? "Stopped" : "Replaced by newer papers"}</span></li>)}
      </ul>
    </section>
  );
}
