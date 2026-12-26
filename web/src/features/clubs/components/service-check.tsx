import { DeskForm } from "@core/desk/desk-form";
import { Card } from "@core/ui/card";
import { longDate } from "@/lib/care-dates";
import { checkService } from "../actions/check-service";
import type { Entry } from "../data/books";
import { hoursText } from "../domain/format";

export function ServiceCheck({ e, who }: { e: Entry; who: string }) {
  const counted = Boolean(e.checked_at);
  return (
    <Card className="grid gap-2">
      <h3 className="text-[17px] long-text">{who}: {e.what}</h3>
      <p className="long-text">{[longDate(e.day), e.minutes && hoursText(e.minutes), e.place].filter(Boolean).join(". ")}</p>
      {counted && <p className="text-[14.5px] text-muted">Counted by {e.checked_name ?? "a leader"}</p>}
      <DeskForm action={checkService} submit={counted ? "Stop counting it" : "Yes, count it"} variant={counted ? "secondary" : "primary"} small hidden={{ entry: e.id, ok: counted ? "no" : "yes" }} />
    </Card>
  );
}
