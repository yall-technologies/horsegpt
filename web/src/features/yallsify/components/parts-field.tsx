import { TickField } from "@core/desk/fields";
import { PARTS } from "../domain/site";

/** Which lists the website fills in by itself from what is already on the page. */
export const PartsField = ({ shows }: { shows: string[] }) => (
  <fieldset className="grid">
    <legend className="label">What else to show</legend>
    <p className="text-[14.5px] text-muted">A list only appears when it has something in it.</p>
    {PARTS.map((p) => <TickField key={p.code} name="shows" value={p.code} label={p.name} hint={p.words} on={shows.includes(p.code)} />)}
  </fieldset>
);
