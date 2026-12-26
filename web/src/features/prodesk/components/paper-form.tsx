import type { Choice } from "@core/desk/choices";
import { DeskForm } from "@core/desk/desk-form";
import { PickField, TextField } from "@core/desk/fields";
import { savePaper } from "../actions/save-paper";
import { NAME_MAX, NUMBER_MAX, RESULT_MAX } from "../domain/lengths";
import { PAPER_KINDS } from "../domain/papers";

export const PaperForm = ({ page, horses, horse, visit, today }: { page: string; horses: Choice[]; horse?: string; visit?: string; today: string }) => (
  <DeskForm action={savePaper} submit="Save this paper" hidden={{ page, visit_id: visit }}>
    <PickField name="horse_id" label="Horse" none="Pick the horse" choices={horses} required value={horse} />
    <PickField name="kind" label="Kind of paper" choices={PAPER_KINDS} required />
    <TextField name="number" label="Number on the paper" max={NUMBER_MAX} />
    <TextField name="lab" label="Lab" max={NAME_MAX} />
    <TextField name="result" label="Result" max={RESULT_MAX} />
    <TextField name="issued_on" label="Day issued" type="date" required value={today} />
    <TextField name="expires_on" label="Runs out" type="date" />
  </DeskForm>
);
