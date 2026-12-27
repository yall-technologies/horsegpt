"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Badge } from "@core/ui/badge";
import { Button } from "@core/ui/button";
import { Icon } from "@core/ui/icons";
import { useCallVet } from "./call-vet";
import { useSubmit } from "./use-submit";
import { saveLaminitisCheckAction } from "@/app/(app)/health/actions";
import { Field, TextInput, Select } from "@/components/care/fields";
import { Note } from "@/components/riding/dialog";
import { DISCLAIMER, OBEL, RISKS, SIGNS, laminitisCheck, type Item, type Level } from "@/lib/laminitis";

import { need } from "@core/data/need";
import { HorseOptions } from "@/components/horses/horse-options";
const TONE: Record<Level, { box: string; badge: "neutral" | "warn" | "danger"; word: string }> = {
  none: { box: "border-line bg-card", badge: "neutral", word: "No result yet" },
  low: { box: "border-line bg-card", badge: "neutral", word: "Keep watching" },
  watch: { box: "border-gold-line bg-gold-soft", badge: "warn", word: "Watch" },
  high: { box: "border-gold-line bg-gold-soft", badge: "warn", word: "Call today" },
  now: { box: "border-[#E7B8B1] bg-error-soft", badge: "danger", word: "Call now" },
};

function Group({ title, hint, items, on, toggle }: { title: string; hint: string; items: Item[]; on: Set<string>; toggle: (id: string) => void }) {
  return (
    <fieldset className="min-w-0 rounded-[16px] border border-line bg-card p-4">
      <legend className="px-1 text-[18px] font-semibold">{title}</legend>
      <p className="mb-2 text-muted">{hint}</p>
      <ul className="grid gap-2">
        {items.map((i) => (
          <li key={i.id}>
            <label className="flex min-h-14 cursor-pointer items-start gap-3 rounded-[12px] border border-line px-3 py-3 hover:bg-soft has-[:checked]:border-teal has-[:checked]:bg-teal-soft">
              <input type="checkbox" checked={on.has(i.id)} onChange={() => toggle(i.id)} className="mt-1 h-6 w-6 shrink-0 accent-[#095751]" />
              <span className="min-w-0"><span className="long-text block font-medium">{i.label}</span>{i.hint && <span className="block text-[14.5px] text-muted">{i.hint}</span>}</span>
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}

export function LaminitisChecker({ horses, horseId, today }: { horses: { id: string; name: string }[]; horseId: string | null; today: string }) {
  const [signs, setSigns] = useState<Set<string>>(new Set());
  const [risks, setRisks] = useState<Set<string>>(new Set());
  const flip = (set: Set<string>, id: string) => { const n = new Set(set); if (n.has(id)) n.delete(id); else n.add(id); return n; };
  const [obel, setObel] = useState("");
  const r = useMemo(() => laminitisCheck(signs, risks, Number(obel) || 0), [signs, risks, obel]);
  const { result, pending, onSubmit } = useSubmit((fd) => saveLaminitisCheckAction(null, fd));
  const t = TONE[r.level];
  const { setChecklist } = useCallVet(), callVet = r.level === "high" || r.level === "now";
  useEffect(() => setChecklist(callVet), [setChecklist, callVet]);
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
      <div className="grid gap-4">
        <Group title="Signs right now" hint="Tick what you see today." items={SIGNS} on={signs} toggle={(id) => setSigns((s) => flip(s, id))} />
        <Group title="Risk factors" hint="Tick what applies to this horse. These raise the odds; they don't mean it has laminitis." items={RISKS} on={risks} toggle={(id) => setRisks((s) => flip(s, id))} />
        <fieldset className="min-w-0 rounded-[16px] border border-line bg-card p-4">
          <legend className="px-1 text-[18px] font-semibold">How lame is the horse? (Obel grade)</legend>
          <p className="mb-2 text-muted">Vets use this 4-step scale for laminitis. Pick the closest. Leave it empty if the horse is sound.</p>
          <ul className="grid gap-2">
            {OBEL.map((o) => (
              <li key={o.grade}>
                <label className="flex min-h-14 cursor-pointer items-start gap-3 rounded-[12px] border border-line px-3 py-3 hover:bg-soft has-[:checked]:border-teal has-[:checked]:bg-teal-soft">
                  <input type="radio" name="obel_pick" checked={obel === String(o.grade)} onChange={() => setObel(String(o.grade))} className="mt-1 h-6 w-6 shrink-0 accent-[#095751]" />
                  <span className="min-w-0"><span className="block font-medium">{o.title}: {o.looks}</span><span className="block text-[14.5px] text-muted">{o.action}</span></span>
                </label>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[14.5px] text-muted">Obel&apos;s 1948 scale, as described by The Horse (thehorse.com/114874).</p>
        </fieldset>
        <div><Button onClick={() => { setSigns(new Set()); setRisks(new Set()); setObel(""); }} disabled={signs.size + risks.size === 0 && !obel}>Clear all</Button></div>
      </div>
      <section aria-labelledby="lam-result" className="lg:sticky lg:top-2">
        <div role="status" aria-live="polite" className={`grid gap-3 rounded-[16px] border p-4 md:p-5 ${t.box}`}>
          <div className="flex flex-wrap items-center gap-2">
            <Icon name={r.level === "none" || r.level === "low" ? "help" : "alert"} />
            <h2 id="lam-result" className="min-w-0 flex-1 text-[20px]">{r.title}</h2>
            <Badge tone={t.badge}>{t.word}</Badge>
          </div>
          {r.named && <ul className="grid gap-1 font-semibold" aria-label="Risk factors you ticked">{r.named.map((n) => <li key={n}>{n}</li>)}</ul>}
          <p>{r.why}</p>
          <ul className="grid list-disc gap-1.5 pl-5">{r.do.map((d) => <li key={d}>{d}</li>)}</ul>
          {r.level !== "none" && <p className="num text-[14.5px] text-muted">Checklist score {r.score} ({signs.size} sign{signs.size === 1 ? "" : "s"}, {risks.size} risk factor{risks.size === 1 ? "" : "s"} ticked)</p>}
        </div>
        <p className="mt-3 rounded-[12px] border border-line bg-card p-3 font-semibold">{DISCLAIMER}</p>
        {horses.length === 0 ? (
          <p className="mt-3 text-[14.5px] text-muted">Add a horse on <Link href="/care">your horse&apos;s health page</Link> to save checks and compare them over time.</p>
        ) : (
          <form onSubmit={onSubmit} className="mt-3 grid gap-3 rounded-[16px] border border-line bg-card p-4" aria-label="Save this check to a horse's record">
            <h3 className="text-[18px]">Save this check to a horse&apos;s record</h3>
            {r.level === "none" && <p className="text-muted">Nothing ticked yet. You can still save that you looked and saw nothing.</p>}
            {[...signs].map((id) => <input key={`s${id}`} type="hidden" name="sign" value={id} />)}
            {[...risks].map((id) => <input key={`r${id}`} type="hidden" name="risk" value={id} />)}
            <input type="hidden" name="obel" value={obel} />
            <Field label="Horse" htmlFor="lam-horse"><Select id="lam-horse" name="horse" defaultValue={horseId ?? need(horses[0], "horses[0]").id}><HorseOptions horses={horses} /></Select></Field>
            <Field label="Day of the check" htmlFor="lam-date"><TextInput id="lam-date" name="date" type="date" defaultValue={today} max={today} required /></Field>
            <Field label="Last EMS or Cushing's blood test (if you know)" htmlFor="lam-tested" hint="Day of the test. We use it to remind you when it is time again."><TextInput id="lam-tested" name="tested" type="date" max={today} aria-describedby="lam-tested-hint" /></Field>
            <Field label="Note" htmlFor="lam-note"><TextInput id="lam-note" name="note" maxLength={300} autoComplete="off" /></Field>
            <div><Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving..." : "Save this check"}</Button></div>
            <Note r={result} />
          </form>
        )}
      </section>
    </div>
  );
}
