import { NEED } from "../config/limits";

/** What someone needs, or what a program helps with: tick as many as fit. */
export const NeedBoxes = ({ picked, label = "What you need" }: { picked: string[]; label?: string }) => (
  <fieldset className="grid gap-1"><legend className="mb-1 font-semibold">{label}</legend>
    <div className="grid gap-x-4 sm:grid-cols-2">{Object.entries(NEED).map(([k, v]) => <label key={k} className="flex min-h-12 items-center gap-3"><input type="checkbox" name="needs" value={k} defaultChecked={picked.includes(k)} className="h-5 w-5" /><span>{v}</span></label>)}</div>
  </fieldset>
);
