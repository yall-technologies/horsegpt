"use client";
import { useId, useState } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { Badge } from "@core/ui/badge";
import { EMPTY_GRAZE_FORM, grazeAnswer, type GrazeAnswer, type GrazeForm } from "@/lib/grazing-answer";
import { GRAZING_TIPS } from "@/lib/laminitis";
import { useCallVet } from "./call-vet";

const RISK = {
  lower: { box: "border-[#B9D8BF] bg-ok-soft", tone: "ok", badge: "Lower", title: "Lower risk right now" },
  caution: { box: "border-gold-line bg-gold-soft", tone: "warn", badge: "Caution", title: "Be careful" },
  high: { box: "border-[#E7B8B1] bg-error-soft", tone: "danger", badge: "High", title: "High sugar risk: skip grass or keep it short" },
} as const;
const ASK = { box: "border-line bg-card", tone: "neutral", badge: "No result yet", title: "Fill this in to get a result" } as const;
const VET = { box: "border-[#E7B8B1] bg-error-soft", tone: "danger", badge: "Call your vet", title: "Not now: call your vet first" } as const;

const UNREAD = { box: "border-gold-line bg-gold-soft", tone: "warn", badge: "No result yet", title: "Your saved foot checks didn't load" } as const;
const LOOK = { ask: ASK, vet: VET, unread: UNREAD } as const;

function Answer({ answer }: { answer: GrazeAnswer }) {
  const look = answer.say === "risk" ? RISK[answer.risk.level] : LOOK[answer.say];
  return (
    <div role="status" aria-live="polite" aria-label="Grazing result" className={`grid gap-2 rounded-[16px] border p-4 ${look.box}`}>
      <div className="flex flex-wrap items-center gap-2"><h3 className="min-w-0 flex-1 text-[19px]">{look.title}</h3><Badge tone={look.tone}>{look.badge}</Badge></div>
      {answer.say === "ask" && <p>Type last night&apos;s low and pick when the horse will graze.</p>}
      {answer.say === "unread" && <p>One of them may say to call your vet. Reload the page before you go by this.</p>}
      {answer.say === "vet" && <p>Something above says to call your vet. Keep your horse off rich grass until your vet says otherwise.</p>}
      {answer.say === "risk" && <><ul className="grid list-disc gap-1 pl-5">{answer.risk.reasons.map((x) => <li key={x}>{x}</li>)}</ul><p className="font-semibold">{answer.risk.bestWindow}</p></>}
      <p className="text-[14.5px] text-muted">A guide for a horse that is prone to laminitis. It is not a test of the grass. Ask your vet about your horse.</p>
    </div>
  );
}

// Is it a risky time for a laminitis-prone horse to graze? Rules from extension pages (see the sources below).
export function GrazingHelper({ month }: { month: number }) {
  const id = useId();
  const [v, setV] = useState<GrazeForm>(EMPTY_GRAZE_FORM);
  const { call, feetRead } = useCallVet(), answer = grazeAnswer(v, month, call, feetRead);
  const chk = (k: "sunny" | "hardFreeze" | "drought" | "newGrowth", label: string) => (
    <label className="flex min-h-14 cursor-pointer items-center gap-3 rounded-[12px] border border-line px-3 py-3 hover:bg-soft has-[:checked]:border-teal has-[:checked]:bg-teal-soft">
      <input type="checkbox" checked={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.checked })} className="h-6 w-6 shrink-0 accent-[#095751]" /><span>{label}</span>
    </label>
  );
  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
      <div className="grid gap-3">
        <Field label="Last night's low (°F)" htmlFor={`${id}-low`} hint="Under 40 °F, or 40 to 45 °F, leaves sugar in the grass"><TextInput id={`${id}-low`} inputMode="numeric" value={v.low} onChange={(e) => setV({ ...v, low: e.target.value })} autoComplete="off" aria-describedby={`${id}-low-hint`} /></Field>
        <Field label="When will the horse graze?" htmlFor={`${id}-hr`}>
          <Select id={`${id}-hr`} value={v.hour} onChange={(e) => setV({ ...v, hour: e.target.value })}>
            <option value="">Pick the time of day</option><option value="1">Night (before 3 a.m.)</option><option value="7">Early morning (3 a.m. to 10 a.m.)</option><option value="12">Late morning to early afternoon</option><option value="16">Late afternoon and evening</option><option value="22">Night (after 8 p.m.)</option>
          </Select>
        </Field>
        {chk("sunny", "Bright sun today")}{chk("hardFreeze", "A hard freeze in the last day or two")}{chk("drought", "Dry, stressed grass (drought)")}{chk("newGrowth", "Young, fast-growing grass")}
      </div>
      <Answer answer={answer} />
      <ul className="grid list-disc gap-1 pl-5 lg:col-span-2">{GRAZING_TIPS.map((t) => <li key={t}>{t}</li>)}</ul>
    </div>
  );
}
