"use client";
import { createContext, Fragment, useContext, useState, useTransition, type ReactNode } from "react";
import { saveToolResultAction } from "../actions/save-result";
import { Field, Select } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { formatWeight, lbToKg, type Units } from "@/lib/units-system";
import { HorseOptions } from "@/components/horses/horse-options";

// Pick one of your horses above a calculator: it fills in the horse's last weight on file and lets you save the answer on that horse's record.
export type ToolHorseOption = { id: string; name: string; weightLb: number | null; weightOn: string | null };
type Ctx = { horse: ToolHorseOption | null };
const Ctx = createContext<Ctx>({ horse: null });
export const useToolHorse = () => useContext(Ctx).horse;

/** The horse's weight as the text a number box wants, in the member's units. Empty when none is on file. */
export function weightText(h: ToolHorseOption | null, units: Units): string {
  if (!h?.weightLb) return "";
  return String(units === "metric" ? Math.round(lbToKg(h.weightLb)) : h.weightLb);
}

export function ToolHorseScope({ horses, units, children }: { horses: ToolHorseOption[]; units: Units; children: ReactNode }) {
  const [id, setId] = useState("");
  const horse = horses.find((h) => h.id === id) ?? null;
  return (
    <Ctx.Provider value={{ horse }}>
      <div className="mb-4 grid gap-1 rounded-[14px] border border-line bg-side p-3">
        <Field label="For which horse? (optional)" htmlFor="tool-horse" hint={horses.length ? "Pick one to fill in its weight and save the answer on its record." : "Add a horse on the Horses page to fill in its weight and save answers on its record."}>
          <Select id="tool-horse" value={id} onChange={(e) => setId(e.target.value)} disabled={!horses.length} aria-describedby="tool-horse-hint">
            <option value="">No horse: just calculate</option>
            <HorseOptions horses={horses} />
          </Select>
        </Field>
        {horse && (horse.weightLb
          ? <p className="text-[14.5px] text-muted">Weight filled in from {horse.name}&apos;s record: {formatWeight(horse.weightLb, units)}{horse.weightOn ? `, ${horse.weightOn}` : ""}. Change it if it&apos;s out of date.</p>
          : <p className="text-[14.5px] text-muted">No weight on {horse.name}&apos;s record yet. Use the weight tape, then save it here.</p>)}
      </div>
      <Fragment key={id}>{children}</Fragment>
    </Ctx.Provider>
  );
}

/** "Save on [horse]'s record" button. Shows only when a horse is picked and there is an answer. */
export function SaveToHorse({ kind, result, details }: { kind: "weight" | "body_condition" | "deworm"; result: string; details: string }) {
  const horse = useToolHorse();
  const [msg, setMsg] = useState<{ ok: boolean; message: string; result: string } | null>(null);
  const [pending, start] = useTransition();
  if (!horse || !result) return null;
  return (
    <div className="grid gap-2">
      <Button type="button" icon="check" disabled={pending} onClick={() => start(async () => {
        try {
          const r = await saveToolResultAction(horse.id, kind, result, details);
          setMsg(r && { ...r, result });
        } catch { setMsg({ ok: false, message: "No signal. Nothing was saved: try again.", result }); }
      })}>{pending ? "Saving…" : `Save on ${horse.name}'s record`}</Button>
      {msg?.result === result && <p role="status" className={msg.ok ? "text-ok" : "text-error"}>{msg.message}</p>}
    </div>
  );
}
