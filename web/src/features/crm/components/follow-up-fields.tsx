import { TextField } from "@core/desk/fields";
import { NEXT_MAX } from "../domain/limits";

export const FollowUpFields = ({ on, what }: { on: string | null; what: string | null }) => (
  <div className="grid gap-3 sm:grid-cols-2">
    <TextField name="next_on" label="Next follow-up day" type="date" value={on} />
    <TextField name="next_what" label="What to do then" max={NEXT_MAX} value={what} placeholder="Call about spring lessons" />
  </div>
);
