"use client";
import { useState } from "react";
import { LinkPicker, type LinkRef } from "@features/uploads-documents";
import { Button } from "@core/ui/button";
import type { ComposeChoices, ComposeStart } from "../domain/compose";

type Tags = { links: LinkRef[]; event: string };

/** Tags horses, farms, businesses and an event on a new post. */
export function TagsField({ start, choices, value, onChange, noEvent }: { start: ComposeStart; choices: ComposeChoices; value: Tags; onChange: (t: Tags) => void; noEvent: boolean }) {
  const [open, setOpen] = useState(Boolean(start.horse || start.profile || start.event));
  const count = value.links.length + (value.event ? 1 : 0);
  const picked = [...choices.horses.filter((h) => h.id === start.horse).map((h) => ({ kind: "horse" as const, id: h.id, label: h.name })), ...choices.profiles.filter((p) => p.id === start.profile).map((p) => ({ kind: "farm" as const, id: p.id, label: p.name }))];
  return (
    <section aria-labelledby="tags-h" className="grid gap-2">
      <h2 id="tags-h" className="text-[16.5px]">Tags{count ? ` (${count})` : ""}</h2>
      {!open ? <Button size="sm" icon="plus" className="justify-self-start" onClick={() => setOpen(true)}>Tag horses, farms, businesses or events</Button> : (
        <div className="grid gap-4">
          <LinkPicker name="tags-draft" label="Tag horses, farms, businesses or other animals" hint="Type a name and tap it. You can tag several." onChange={(links) => onChange({ ...value, links })} initial={picked} />
          {!noEvent && (
            <div className="field">
              <label htmlFor="tag-event">Event</label>
              <select id="tag-event" value={value.event} onChange={(e) => onChange({ ...value, event: e.target.value })} className="input min-h-12" disabled={!choices.events.length}>
                <option value="">{choices.events.length ? "No event" : "No events yet."}</option>
                {choices.events.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
