import { DeskForm } from "@core/desk/desk-form";
import { PickField, TextField, TickField } from "@core/desk/fields";
import { Fold } from "@core/desk/bits";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { longDate } from "@/lib/care-dates";
import { markDue } from "../actions/mark-due";
import type { Due } from "../data/dues";
import { money } from "../domain/format";
import { PAY_HOWS } from "../domain/kinds";

export function DueCard({ d, who, leads }: { d: Due; who: string; leads: boolean }) {
  return (
    <Card className="grid gap-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="text-[17px] long-text">{d.what}: {who}</h3>
        <Badge tone={d.paid_on ? "ok" : "warn"}>{d.paid_on ? "Paid" : "Not paid"}</Badge>
      </div>
      <p>{money(Number(d.amount_cents))}, due {longDate(d.due_on)}.{d.paid_on ? ` Paid ${longDate(d.paid_on)}${d.how ? ` by ${d.how.toLowerCase()}` : ""}.` : ""}</p>
      {leads && !d.paid_on && (
        <>
          <Fold title="Mark paid">
            <DeskForm action={markDue} submit="Mark paid" hidden={{ due: d.id, step: "paid" }}>
              <PickField name="how" label="How they paid" choices={PAY_HOWS} required />
              <TextField name="paid_on" label="Day paid" type="date" hint="Leave empty for today." />
            </DeskForm>
          </Fold>
          <Fold title="Drop it">
            <DeskForm action={markDue} submit="Drop this due" variant="danger" small hidden={{ due: d.id, step: "drop" }}>
              <TickField name="sure" label="Yes, remove it for good" />
            </DeskForm>
          </Fold>
        </>
      )}
      {leads && d.paid_on && <DeskForm action={markDue} submit="Not paid after all" variant="secondary" small hidden={{ due: d.id, step: "unpaid" }} />}
    </Card>
  );
}
