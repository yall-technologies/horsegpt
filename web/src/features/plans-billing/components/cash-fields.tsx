"use client";
import { ButtonLink, Card, Icon } from "@core/ui";

export function DollarField({ id, name, label, value, onChange, hint }: { id: string; name: string; label: string; value: string; onChange: (v: string) => void; hint?: string }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="relative">
        <span aria-hidden className="pointer-events-none absolute inset-y-0 left-4 grid place-items-center text-muted">$</span>
        <input id={id} name={name} className="input w-full pl-8 tabular-nums" inputMode="decimal" autoComplete="off" placeholder="0.00" required value={value}
          onChange={(e) => onChange(e.target.value)} aria-describedby={hint ? `${id}-hint` : undefined} />
      </div>
      {hint && <p id={`${id}-hint`} className="hint">{hint}</p>}
    </div>
  );
}

export function NoteField({ value, onChange, max }: { value: string; onChange: (v: string) => void; max: number }) {
  return (
    <div className="field">
      <label htmlFor="cash-note">What it&rsquo;s for (optional)</label>
      <input id="cash-note" name="note" className="input" maxLength={max} value={value} onChange={(e) => onChange(e.target.value)} />
      <p className="hint">They&rsquo;ll see this. Up to {max} letters.</p>
    </div>
  );
}

export function CashDone({ text, again }: { text: string; again: { href: string; label: string } }) {
  return (
    <Card className="grid justify-items-start gap-4">
      <p role="status" className="flex items-center gap-2 text-[19px] font-semibold"><Icon name="check" className="text-ok" />{text}</p>
      <div className="flex flex-wrap gap-2">
        <ButtonLink href="/wallet" variant="primary">Back to Yalls Cash</ButtonLink>
        {/* A full load, so the finished form starts empty. */}
        <a href={again.href} className="inline-flex min-h-12 items-center px-3 font-semibold">{again.label}</a>
      </div>
    </Card>
  );
}
