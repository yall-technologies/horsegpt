import { choicesOf } from "@core/desk/choices";
import { DeskForm } from "@core/desk/desk-form";
import { PickField, TextField } from "@core/desk/fields";
import { Card } from "@core/ui/card";
import { liveNumbers, liveText } from "@core/policy/live";
import { saveDesk } from "../actions/save-desk";
import { LICENSE_MAX, PLACE_MAX } from "../domain/lengths";
import type { Desk } from "../domain/types";

export async function SetupForm({ page, desk }: { page: string; desk?: Desk }) {
  const [trades, usual] = await Promise.all([liveText("pro_trades"), liveNumbers(["pro_visit_minutes", "pro_cycle_days"])]);
  return (
    <Card>
      <DeskForm action={saveDesk} submit={desk ? "Save changes" : "Set up my office"} hidden={{ page }} keep go={!desk}>
        <PickField name="trade" label="Your kind of work" none="Pick one" choices={choicesOf(trades)} required value={desk?.trade} />
        <TextField name="license" label="License number" max={LICENSE_MAX} value={desk?.license_no} />
        <TextField name="home" label="Home base" hint="Where your day starts." max={PLACE_MAX} value={desk?.home_place} />
        <TextField name="minutes" label="Minutes per visit" numbers value={desk?.visit_minutes ?? usual.pro_visit_minutes} />
        <TextField name="cycle" label="Days between visits" hint={`Each horse can have its own. Leave it empty if you have no set number. A farrier who leaves it empty gets ${usual.pro_cycle_days}.`} numbers value={desk?.cycle_days} />
      </DeskForm>
    </Card>
  );
}
