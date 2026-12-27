"use client";
import { useEffect, useState, useTransition, type MouseEvent } from "react";
import { Button } from "@core/ui/button";
import { supabaseBrowser } from "@core/supabase/client";
import { withoutLocation } from "@core/photos/strip-location";
import { receiptOnAction } from "../actions/receipt-on-action";
import { receiptReadAction } from "../actions/receipt-read-action";
import type { ReceiptStart } from "../domain/receipt";

const BASE36 = 36;
const NAME_TAIL = -60;
const BOXES = { day: "date", amount: "amount", vendor: "vendor", categoryId: "category" } as const;

/** Puts what was read into the form's boxes. Boxes nothing was read for keep what they had. */
export function fillBoxes(start: ReceiptStart, form: HTMLFormElement) {
  for (const [key, name] of Object.entries(BOXES)) {
    const value = start[key as keyof ReceiptStart];
    const box = form.elements.namedItem(name);
    if (value && (box instanceof HTMLInputElement || box instanceof HTMLSelectElement)) box.value = value;
  }
}

type Said = { ok: boolean; message: string; check?: string[] } | null;

/** "Read this receipt" under the file box of a new expense. Shows only while Admin has it switched on.
    It reads the first photo picked and hands back what to fill in. The member still presses save. */
export function ReceiptReader({ onRead }: { onRead: (start: ReceiptStart, form: HTMLFormElement) => void }) {
  const [on, setOn] = useState(false);
  const [said, setSaid] = useState<Said>(null);
  const [pending, start] = useTransition();
  useEffect(() => { let live = true; receiptOnAction().then((v) => { if (live) setOn(v); }).catch(() => {}); return () => { live = false; }; }, []);
  if (!on) return null;

  const read = (e: MouseEvent<HTMLButtonElement>) => {
    const form = e.currentTarget.form;
    if (!form) return;
    const input = form.elements.namedItem("files");
    const picks = form.elements.namedItem("category");
    const categories = picks instanceof HTMLSelectElement ? [...picks.options].map((o) => o.value) : [];
    const photo = input instanceof HTMLInputElement ? [...(input.files ?? [])].find((f) => f.type.startsWith("image/")) : undefined;
    if (!photo) { setSaid({ ok: false, message: "Pick a photo of the receipt first." }); return; }
    setSaid(null);
    start(async () => {
      try {
        const sb = supabaseBrowser();
        const { data: u } = await sb.auth.getUser();
        if (!u.user) { setSaid({ ok: false, message: "Sign in again." }); return; }
        const path = `${u.user.id}/receipts/read-${Date.now().toString(BASE36)}-${photo.name.replace(/[^\w.-]+/g, "_").slice(NAME_TAIL)}`;
        const up = await sb.storage.from("records").upload(path, await withoutLocation(photo), { contentType: photo.type, upsert: false });
        if (up.error) { setSaid({ ok: false, message: "That photo didn't upload. Try again, or type it in." }); return; }
        const f = new FormData();
        f.set("path", path);
        for (const c of categories) f.append("category", c);
        const r = await receiptReadAction(f);
        // This copy was only for reading. Saving the expense keeps its own.
        await sb.storage.from("records").remove([path]);
        setSaid(r);
        if (r.ok && r.start) onRead(r.start, form);
      } catch { setSaid({ ok: false, message: "No signal. You can type it in." }); }
    });
  };
  return (
    <div className="grid gap-2">
      <div><Button icon="photo" disabled={pending} onClick={read}>{pending ? "Reading..." : "Read this receipt"}</Button></div>
      <div role="status" aria-live="polite" className={said ? "rounded-[12px] border border-line bg-soft px-3 py-2" : "sr-only"}>
        {said && <p className="font-semibold">{said.message}</p>}
        {said?.check && said.check.length > 0 && (
          <><p>Check these:</p><ul className="flex flex-wrap gap-x-4">{said.check.map((c) => <li key={c}>{c}</li>)}</ul></>
        )}
      </div>
    </div>
  );
}
