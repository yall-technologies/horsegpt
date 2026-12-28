import { Part } from "@core/desk/bits";
import { DeskForm } from "@core/desk/desk-form";
import { TextField } from "@core/desk/fields";
import { longDate } from "@/lib/care-dates";
import { markPaid } from "../actions/mark-paid";
import { moneyText } from "../domain/money";
import type { Visit } from "../domain/types";

export const PaidPart = ({ visit, today }: { visit: Visit; today: string }) => (
  <Part id="paid" title="Money">
    {visit.paid_on ? <>
      <p>Paid {longDate(visit.paid_on)}.</p>
      <DeskForm action={markPaid} submit="Not paid after all" variant="secondary" small hidden={{ visit: visit.id, undo: "1" }} />
    </> : <>
      <p>{visit.charge_cents ? `${moneyText(visit.charge_cents)} not paid yet.` : "Not marked paid."}</p>
      <DeskForm action={markPaid} submit="Mark paid" hidden={{ visit: visit.id }}>
        <TextField name="paid_on" label="Day they paid" type="date" required value={today} />
      </DeskForm>
    </>}
  </Part>
);
