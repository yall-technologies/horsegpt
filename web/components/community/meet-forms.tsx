"use client";
import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { deleteCardAction, saveCardAction, waveAction } from "@/app/(app)/community/actions";
import { DISCIPLINES, LOOKING_FOR } from "@/lib/community";
import { buttonClass, Icon } from "@/components/ui";
import { ActionForm, Check, StateSelect, Submit, TextArea, TextInput } from "./bits";

type Existing = {
  headline: string | null; about: string | null; disciplines: string[]; city: string | null; state: string | null;
  looking_for: string[]; adult_confirmed_at: string | null; visible: boolean;
};

export function CardForm({ kind, existing }: { kind: "buddy" | "dating"; existing?: Existing }) {
  const known = new Set<string>(DISCIPLINES);
  const other = (existing?.disciplines ?? []).filter((d) => !known.has(d)).join(", ");
  return (
    <ActionForm action={saveCardAction} className="max-w-2xl" label={kind === "dating" ? "Your dating card" : "Your ride buddy card"}>
      <input type="hidden" name="kind" value={kind} />
      <TextInput name="headline" label="Headline" maxLength={160} defaultValue={existing?.headline ?? ""}
        placeholder={kind === "dating" ? "Barrel racer who loves early mornings at the barn" : "Looking for trail buddies on weekends"} />
      <TextArea name="about" label="A little about you" maxLength={600} rows={4} defaultValue={existing?.about ?? ""}
        hint="Keep it about horses and what you enjoy. Don't share your address, phone number or email here." />
      {kind === "buddy" && (
        <fieldset className="grid gap-2">
          <legend className="mb-1.5 font-semibold">What are you looking for?</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {LOOKING_FOR.map(([v, l]) => <Check key={v} name="looking_for" value={v} label={l} defaultChecked={existing ? existing.looking_for.includes(v) : v === "riding_buddy"} />)}
          </div>
        </fieldset>
      )}
      <fieldset className="grid gap-2">
        <legend className="mb-1.5 font-semibold">What do you ride? Pick up to 6.</legend>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {DISCIPLINES.filter((d) => d !== "Other").map((d) => (
            <label key={d} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-[12px] border border-line px-3 text-[15px] has-[:checked]:border-ink has-[:checked]:bg-soft">
              <input type="checkbox" name="disciplines" value={d} defaultChecked={existing?.disciplines.includes(d)} className="h-5 w-5 shrink-0 accent-[var(--color-teal)]" />{d}
            </label>
          ))}
        </div>
        <TextInput name="other_disciplines" label="Something else? (optional)" maxLength={200} defaultValue={other} placeholder="Mounted shooting, polo" />
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextInput name="city" label="Town or area" maxLength={80} defaultValue={existing?.city ?? ""} hint="A town or area is enough. Never your address." />
        <StateSelect defaultValue={existing?.state} />
      </div>
      <fieldset className="grid gap-2">
        <legend className="mb-1.5 font-semibold">Who can see your card?</legend>
        <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[12px] border border-line px-3 has-[:checked]:border-ink has-[:checked]:bg-soft">
          <input type="radio" name="visible" value="yes" defaultChecked={existing ? existing.visible : true} className="h-5 w-5 accent-[var(--color-teal)]" />
          <span>{kind === "dating" ? "Other adults in dating" : "Members looking for ride buddies"}</span>
        </label>
        <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[12px] border border-line px-3 has-[:checked]:border-ink has-[:checked]:bg-soft">
          <input type="radio" name="visible" value="no" defaultChecked={existing ? !existing.visible : false} className="h-5 w-5 accent-[var(--color-teal)]" />
          <span>No one for now (hidden)</span>
        </label>
      </fieldset>
      {kind === "dating" && !existing?.adult_confirmed_at && (
        <Check name="adult" label={<><strong>I am 18 or older.</strong> Dating on HorseGPT is for adults only.</>} required />
      )}
      <Submit pendingText="Saving…">{existing ? "Save card" : "Make my card"}</Submit>
    </ActionForm>
  );
}

export function RemoveCard({ kind }: { kind: "buddy" | "dating" }) {
  return (
    <ActionForm action={deleteCardAction} label="Remove card">
      <input type="hidden" name="kind" value={kind} />
      <Submit variant="danger" pendingText="Removing…">{kind === "dating" ? "Leave dating and remove my card" : "Remove my card"}</Submit>
    </ActionForm>
  );
}

/** Wave: changes at once, goes back if it fails. When both have waved, shows Message. */
export function WaveButton({ to, kind, waved, wavedMe, name }: { to: string; kind: "buddy" | "dating"; waved: boolean; wavedMe: boolean; name: string }) {
  const [base, setBase] = useState(waved);
  const [on, setOn] = useOptimistic(base);
  const [, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const mutual = on && wavedMe;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" aria-pressed={on} className={buttonClass(on ? "secondary" : "primary", "sm")}
        onClick={() => start(async () => {
          setErr(null);
          setOn(!on);
          const r = await waveAction(to, kind, !on);
          if (r.ok) setBase(!on); else setErr(r.error);
        })}>
        <span aria-hidden="true">👋</span>{on ? "Waved" : wavedMe ? "Wave back" : "Wave"}
        <span className="sr-only"> at {name}</span>
      </button>
      {mutual && (
        <Link href={`/messages/new?to=${to}`} className={buttonClass("primary", "sm")}><Icon name="chat" size={18} />Message</Link>
      )}
      <span aria-live="polite" className="text-[14.5px] text-muted">{mutual ? "You both waved." : on ? "They'll see your wave." : ""}</span>
      {err && <span role="alert" className="basis-full text-[14px] font-semibold text-error">{err}</span>}
    </div>
  );
}
