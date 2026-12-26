import { Field, Select, TextInput } from "@/components/care/fields";
import { pairs, PURPOSES, TRANSPORT } from "../domain/words";
import type { PlanInitial } from "./plan-initial";

const TITLE_MAX = 120;

/** Name, what the trip is for, how the horses get there, and when. */
export function PlanBasicsFields({ initial, today }: { initial: PlanInitial; today: string }) {
  const min = initial.tripId ? undefined : today;
  return (
    <>
      <Field label="Trip name" htmlFor="title" hint="For example: Fort Worth futurity, or Trail ride at the lake">
        <TextInput id="title" name="title" required maxLength={TITLE_MAX} aria-describedby="title-hint" defaultValue={initial.title ?? ""} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="What's it for? (optional)" htmlFor="purpose">
          <Select id="purpose" name="purpose" defaultValue={initial.purpose ?? ""}>
            <option value="">Pick one</option>
            {pairs(PURPOSES).map(([k, w]) => <option key={k} value={k}>{w}</option>)}
          </Select>
        </Field>
        <Field label="How are they going?" htmlFor="transport">
          <Select id="transport" name="transport" defaultValue={initial.transport ?? "own_rig"}>
            {pairs(TRANSPORT).map(([k, w]) => <option key={k} value={k}>{w}</option>)}
          </Select>
        </Field>
        <Field label="Leave on" htmlFor="leave"><TextInput id="leave" name="leave" type="date" required min={min} defaultValue={initial.leaveOn ?? ""} /></Field>
        <Field label="Home on (optional)" htmlFor="return"><TextInput id="return" name="return" type="date" min={min} defaultValue={initial.returnOn ?? ""} /></Field>
        <Field label="Leaving at (optional)" htmlFor="leaveTime"><TextInput id="leaveTime" name="leaveTime" type="time" defaultValue={initial.leaveTime ?? ""} /></Field>
      </div>
    </>
  );
}
