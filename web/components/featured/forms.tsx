"use client";
import { useActionState, useId } from "react";
import { featureAction, horseSaleAction, type FormResult } from "@/app/(app)/featured/actions";
import { Button } from "@/components/ui/button";
import { Field, FormNote, Select } from "@/components/care/fields";

const isRedirect = (e: unknown) => Boolean(e && typeof e === "object" && "digest" in e && String((e as { digest?: string }).digest).startsWith("NEXT_REDIRECT"));
const safe = (fn: (p: FormResult, f: FormData) => Promise<FormResult>) => async (p: FormResult, f: FormData): Promise<FormResult> => {
  try { return await fn(p, f); } catch (e) { if (isRedirect(e)) throw e; return { ok: false, message: "No signal, or the server didn't answer. Nothing was charged: try again." }; }
};

/** Two buttons: feature for 7 or 30 days. Opens Stripe's test payment page. */
export function FeatureButtons({ kind, item, title, p7, p30, on, already }: { kind: string; item: string; title: string; p7: string; p30: string; on: boolean; already?: boolean }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(safe(featureAction), null);
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="item" value={item} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" name="days" value="7" size="sm" variant="primary" disabled={pending || !on}>{already ? "Add 7 days" : "Feature 7 days"} · {p7}<span className="sr-only"> for {title}</span></Button>
        <Button type="submit" name="days" value="30" size="sm" disabled={pending || !on}>{already ? "Add 30 days" : "30 days"} · {p30}<span className="sr-only"> for {title}</span></Button>
      </div>
      {pending && <p role="status" className="text-[15px] text-muted">Opening the payment page…</p>}
      <FormNote result={result} />
    </form>
  );
}

export function HorseSaleForm({ horses }: { horses: { id: string; label: string; status: string | null }[] }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(safe(horseSaleAction), null);
  const id = useId();
  return (
    <form action={action} className="grid gap-3">
      <div className="grid gap-3 md:grid-cols-[2fr_1fr_auto] md:items-end">
        <Field label="Horse" htmlFor={`${id}-h`}>
          <Select id={`${id}-h`} name="horse" defaultValue={horses[0]?.id}>
            {horses.map((h) => <option key={h.id} value={h.id}>{h.label}{h.status === "for_sale" ? " (for sale)" : h.status === "for_lease" ? " (for lease)" : ""}</option>)}
          </Select>
        </Field>
        <Field label="Listing" htmlFor={`${id}-s`}>
          <Select id={`${id}-s`} name="status" defaultValue="for_sale">
            <option value="for_sale">For sale</option><option value="for_lease">For lease</option><option value="not_for_sale">Not for sale</option>
          </Select>
        </Field>
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
      </div>
      <FormNote result={result} />
    </form>
  );
}
