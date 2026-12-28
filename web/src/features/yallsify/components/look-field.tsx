import { LOOKS } from "../domain/site";

export const LookField = ({ value }: { value: string }) => (
  <fieldset className="grid gap-1">
    <legend className="label">Look</legend>
    {LOOKS.map((l) => (
      <label key={l.code} className="flex min-h-12 cursor-pointer items-center gap-3">
        <input type="radio" name="look" value={l.code} defaultChecked={l.code === value} />
        <span>{l.name}<span className="block text-[14.5px] text-muted">{l.words}</span></span>
      </label>
    ))}
  </fieldset>
);
