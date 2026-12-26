import { Fold } from "@core/desk/bits";
import { DeskForm } from "@core/desk/desk-form";
import { nameOf } from "@core/desk/choices";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { longDate } from "@/lib/care-dates";
import { dropPaper } from "../actions/drop-paper";
import { PAPER_KINDS, runsOut } from "../domain/papers";
import type { Paper } from "../domain/types";

export function PaperCard({ paper: p, horse, today, soon }: { paper: Paper; horse: string; today: string; soon: number }) {
  const out = runsOut(p.expires_on, today, soon), kind = nameOf(PAPER_KINDS, p.kind);
  return (
    <Card className="grid gap-2">
      <div className="flex flex-wrap items-start justify-between gap-2"><h2 className="text-[19px] long-text">{horse}: {kind}</h2><Badge tone={out.tone}>{out.words}</Badge></div>
      <p className="long-text">{[p.number && `Number ${p.number}`, `Issued ${longDate(p.issued_on)}`, p.lab && `Lab ${p.lab}`, p.result && `Result ${p.result}`].filter(Boolean).join(". ")}</p>
      <Fold title={`Remove the ${kind} for ${horse}`}>
        <p className="pb-3 text-muted">This removes it from your list for good.</p>
        <DeskForm action={dropPaper} submit="Remove this paper" variant="danger" small hidden={{ paper: p.id }} />
      </Fold>
    </Card>
  );
}
