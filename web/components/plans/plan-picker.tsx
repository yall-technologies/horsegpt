"use client";
import { useState } from "react";
import { Badge, Button, Icon, cx } from "@/components/ui";
import type { PlanKey } from "@/lib/data/plans";

export type Plan = { key: PlanKey; name: string; price: string; per: string | null; short: string; features: string[]; recommended?: boolean };

// Laptop: a card per plan, each with its own button. Phone: a list you pick from, then one big button.
// Payments are not open yet: choosing a plan only says so. Nothing is charged and no card is asked for.
export function PlanPicker({ plans, current }: { plans: Plan[]; current: PlanKey }) {
  const [pick, setPick] = useState<PlanKey>(plans.find((p) => p.recommended)?.key ?? current);
  const [said, setSaid] = useState<string | null>(null);
  const label = (p: Plan) => (p.key === current ? "Current plan" : p.key === "business" ? "Ask about Business" : `Choose ${p.name}`);
  const choose = (p: Plan) => setSaid(p.key === current ? `You're on ${p.name}.` : `Plans open soon. You're on ${plans.find((x) => x.key === current)?.name ?? "Free"}.`);
  const picked = plans.find((p) => p.key === pick)!;

  return (
    <div className="grid gap-4">
      <p role="status" aria-live="polite" className={cx("notice flex items-center gap-2 font-semibold", !said && "sr-only")}>
        {said && <Icon name="alert" className="text-gold-ink" />}{said}
      </p>

      {/* Laptop */}
      <ul className="hidden gap-4 md:grid md:grid-cols-3">
        {plans.map((p) => (
          <li key={p.key} className={cx("flex flex-col rounded-[16px] border bg-card p-5", p.recommended ? "border-2 border-teal" : "border-line")}>
            <h2 className="flex flex-wrap items-center gap-2 text-[19px]">{p.name}{p.recommended && <Badge tone="gold">Recommended</Badge>}</h2>
            <p className="mt-2"><span className="text-[32px] font-bold tabular-nums">{p.price}</span>{p.per && <span className="text-muted"> {p.per}</span>}</p>
            <ul className="mt-4 grid flex-1 content-start gap-2">
              {p.features.map((f) => <li key={f} className="flex gap-2.5"><Icon name="check" size={18} className="mt-0.5 text-teal" />{f}</li>)}
            </ul>
            <Button variant={p.recommended ? "primary" : "secondary"} className="mt-5 w-full" onClick={() => choose(p)} aria-current={p.key === current || undefined}>
              {label(p)}
            </Button>
          </li>
        ))}
      </ul>

      {/* Phone */}
      <fieldset className="grid gap-3 md:hidden">
        <legend className="sr-only">Pick a plan</legend>
        {plans.map((p) => {
          const on = p.key === pick;
          return (
            <label key={p.key} className={cx("grid cursor-pointer gap-3 rounded-[16px] border p-4 has-[input:focus-visible]:outline-[3px] has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-teal", on ? "border-2 border-teal bg-soft" : "border-line bg-card")}>
              <input type="radio" name="plan" value={p.key} checked={on} onChange={() => setPick(p.key)} className="sr-only" />
              <span className="flex items-start justify-between gap-3">
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2 text-[19px] font-bold">{p.name}
                    {p.recommended && <Badge tone="gold">Recommended</Badge>}
                    {p.key === current && <Badge>Current</Badge>}
                  </span>
                  {!on && <span className="block text-muted">{p.short}</span>}
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-[19px] font-bold tabular-nums">{p.price}</span>
                  {p.per && <span className="block text-[15px] text-muted">{p.per.replace("/", "per ")}</span>}
                </span>
              </span>
              {on && (
                <ul className="grid gap-2">
                  {p.features.map((f) => <li key={f} className="flex gap-2.5"><Icon name="check" size={18} className="mt-1 text-teal" />{f}</li>)}
                </ul>
              )}
              {on && <span className="sr-only">Selected</span>}
            </label>
          );
        })}
        <Button variant="primary" className="w-full" onClick={() => choose(picked)}>{label(picked)}</Button>
      </fieldset>
    </div>
  );
}
