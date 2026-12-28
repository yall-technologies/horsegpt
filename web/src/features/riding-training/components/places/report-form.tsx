"use client";
import { useId, useState } from "react";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { Icon } from "@core/ui/icons";
import { fileReportAction } from "../../actions/file-report";
import { ActionForm } from "./action-form";
import { getSpot } from "./position";

export function ReportForm({ words, routes }: { words: { key: string; label: string; warn: boolean }[]; routes: { id: string; name: string }[] }) {
  const id = useId();
  const [spot, setSpot] = useState<{ lat: number; lng: number } | null>(null);
  const [message, setMessage] = useState("");
  const here = async () => {
    try { setSpot(await getSpot()); setMessage("Position added."); }
    catch (e) { setMessage((e as Error).message); }
  };
  return (
    <ActionForm action={fileReportAction} submit="Share report" icon="send">
      <Field label="Place name" htmlFor={`${id}-place`}><TextInput id={`${id}-place`} name="place" required maxLength={80} autoComplete="off" /></Field>
      <fieldset className="grid gap-1">
        <legend className="mb-1 font-semibold">What did you find?</legend>
        <div className="grid gap-1 sm:grid-cols-2">
          {words.map((w) => (
            <label key={w.key} className="flex min-h-12 items-center gap-3">
              <input type="checkbox" name="words" value={w.key} className="h-6 w-6" />
              <span className="flex items-center gap-1.5">{w.warn && <Icon name="alert" size={16} />}{w.label}{w.warn && <span className="text-muted">(warning)</span>}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Note (optional)" htmlFor={`${id}-note`}><TextArea id={`${id}-note`} name="note" maxLength={500} /></Field>
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" icon="pin" onClick={here}>Use my position</Button>
        <p role="status" aria-live="polite" className="text-muted">{message}</p>
      </div>
      {spot && <><input type="hidden" name="lat" value={spot.lat} /><input type="hidden" name="lng" value={spot.lng} /></>}
      {routes.length > 0 && (
        <Field label="Or use the start of one of my routes" htmlFor={`${id}-route`}>
          <Select id={`${id}-route`} name="routeId" defaultValue="">
            <option value="">No route</option>
            {routes.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </Select>
        </Field>
      )}
    </ActionForm>
  );
}
