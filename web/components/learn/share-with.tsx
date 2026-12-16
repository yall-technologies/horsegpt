import { useId } from "react";
import type { Barn } from "@/lib/data/learn";

// Who can see a new item before a HorseGPT editor checks it: only me, or my farm or team too.
export function ShareWith({ barns, value, onChange }: { barns: Barn[]; value?: string; onChange?: (v: string) => void }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={`${id}-b`}>Who can see it for now</label>
      <select id={`${id}-b`} name="barn_id" className="input" disabled={!barns.length}
        {...(onChange ? { value: value ?? "", onChange: (e: React.ChangeEvent<HTMLSelectElement>) => onChange(e.target.value) } : { defaultValue: "" })}>
        <option value="">Only me</option>
        {barns.map((b) => <option key={b.barn_id} value={b.barn_id}>Me and my team at {b.name}</option>)}
      </select>
      <p className="hint">To share with everyone on HorseGPT, save it first, then ask for a check.</p>
    </div>
  );
}
