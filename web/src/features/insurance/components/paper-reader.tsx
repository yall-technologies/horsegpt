"use client";
import { useId, useRef, useState, useTransition, type MouseEvent } from "react";
import { Button } from "@core/ui/button";
import { Field, TextInput } from "@/components/care/fields";
import { supabaseBrowser } from "@core/supabase/client";
import { withoutLocation } from "@core/photos/strip-location";
import { paperReadAction } from "../actions/paper-read-action";

const BASE36 = 36;
const NAME_TAIL = -60;
type Said = { ok: boolean; message: string; check?: string[] } | null;

/** Puts what was read into the form's boxes. Boxes nothing was read for keep what they had. */
function fill(form: HTMLFormElement, boxes: Record<string, string>) {
  for (const [name, value] of Object.entries(boxes)) {
    const box = form.elements.namedItem(name);
    if (box instanceof HTMLInputElement || box instanceof HTMLSelectElement) box.value = value;
  }
}

/** "Read this page": sends one photo of the policy to be read and fills the boxes. The member checks them and still presses save. */
export function PaperReader() {
  const id = useId();
  const pick = useRef<HTMLInputElement>(null);
  const [said, setSaid] = useState<Said>(null);
  const [pending, start] = useTransition();
  const read = (e: MouseEvent<HTMLButtonElement>) => {
    const form = e.currentTarget.form, photo = pick.current?.files?.[0];
    if (!form) return;
    if (!photo) { setSaid({ ok: false, message: "Pick a photo of the page first." }); return; }
    setSaid(null);
    start(async () => {
      try {
        const sb = supabaseBrowser();
        const { data: u } = await sb.auth.getUser();
        if (!u.user) { setSaid({ ok: false, message: "Sign in again." }); return; }
        const path = `${u.user.id}/insurance/read-${Date.now().toString(BASE36)}-${photo.name.replace(/[^\w.-]+/g, "_").slice(NAME_TAIL)}`;
        const up = await sb.storage.from("records").upload(path, await withoutLocation(photo), { contentType: photo.type, upsert: false });
        if (up.error) { setSaid({ ok: false, message: "That photo didn't upload. Try again, or type it in." }); return; }
        const f = new FormData();
        f.set("path", path);
        const r = await paperReadAction(f);
        // This copy was only for reading.
        await sb.storage.from("records").remove([path]);
        setSaid(r);
        if (r.ok && r.boxes) fill(form, r.boxes);
      } catch { setSaid({ ok: false, message: "No signal. You can type it in." }); }
    });
  };
  return (
    <div className="grid gap-2 rounded-[14px] border border-line bg-soft p-3">
      <Field label="Photo of the policy page" htmlFor={id} hint="Optional. It fills in the boxes below for you to check."><TextInput id={id} ref={pick} type="file" accept="image/*" aria-describedby={`${id}-hint`} /></Field>
      <div><Button icon="photo" disabled={pending} onClick={read}>{pending ? "Reading..." : "Read this page"}</Button></div>
      <div role="status" aria-live="polite">
        {said && <p className="font-semibold">{said.message}</p>}
        {said?.check && said.check.length > 0 && <><p>Check these:</p><ul className="flex flex-wrap gap-x-4">{said.check.map((c) => <li key={c}>{c}</li>)}</ul></>}
      </div>
    </div>
  );
}
