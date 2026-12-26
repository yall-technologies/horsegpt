import { DeskForm } from "@core/desk/desk-form";
import { TickField } from "@core/desk/fields";
import { Part } from "@core/desk/bits";
import { saveCame } from "../actions/save-came";
import type { Mark } from "../data/meetings";
import type { Rider } from "../data/roster";
import { GOING } from "../domain/kinds";

/** The leader's list: what each rider said, and a tick for who came. */
export function RollPart({ meeting, riders, marks }: { meeting: string; riders: Rider[]; marks: Mark[] }) {
  const said = (rider: string) => GOING.find((g) => g.code === marks.find((m) => m.rider_id === rider)?.going)?.name ?? "No answer";
  return (
    <Part id="came" title="Who came">
      {riders.length === 0 ? <p className="text-muted">No riders yet. Say yes to riders on the Riders tab first.</p> : (
        <DeskForm action={saveCame} submit="Save who came" hidden={{ meeting }} keep>
          {riders.map((r) => <TickField key={r.id} name="came" value={r.id} label={r.name} hint={`Said: ${said(r.id)}`} on={marks.some((m) => m.rider_id === r.id && m.came === true)} />)}
        </DeskForm>
      )}
    </Part>
  );
}
