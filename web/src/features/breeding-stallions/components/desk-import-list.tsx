import { Badge } from "@core/ui/badge";
import type { ImportRow } from "../services/import-report";

export function DeskImportList({ rows }: { rows: ImportRow[] }) {
  return (
    <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
      {rows.map((r) => (
        <li key={`${r.line}-${r.mare}`} className="grid gap-1 px-4 py-3">
          <p className="flex flex-wrap items-center gap-2">
            <span className="long-text font-semibold">{r.mare}</span>
            <Badge tone={r.says === "new" ? "ok" : r.says === "bad" ? "danger" : "neutral"}>{r.says === "new" ? "New" : r.says === "here" ? "Already here" : "Can't read"}</Badge>
          </p>
          <p className="long-text text-[15px] text-muted">Line {r.line}{r.detail ? ` · ${r.detail}` : ""}</p>
          {r.why && <p className="long-text text-[15px]">Why: {r.why}</p>}
          {r.match && <p className="long-text text-[15px]">That number matches {r.match}. Check it is the same mare.</p>}
        </li>
      ))}
    </ul>
  );
}
