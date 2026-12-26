import { Card } from "@core/ui";
import type { ReportLine } from "../domain/evening-report";

export function EveningReportLines({ lines }: { lines: ReportLine[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {lines.map((l) => (
        <li key={l.key}>
          <Card>
            <p className="text-[14px] font-semibold text-muted">{l.label}</p>
            <p className="text-[24px] font-bold tabular-nums">{l.value}</p>
            {l.change && <p className="text-[14px] text-muted">{l.change}</p>}
          </Card>
        </li>
      ))}
    </ul>
  );
}
