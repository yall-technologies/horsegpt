"use client";
import { useActionState, useMemo, useState } from "react";
import { gradualAction } from "@/app/(app)/barn/feed/actions";
import type { ActionResult } from "@/app/(app)/barn/actions";
import { Field, Select, TextInput } from "@/components/care/fields";
import { Button, Card } from "@core/ui";
import { FEED_KINDS, type FeedPlan } from "@/lib/barn-shared";
import { FEED_SOURCES, GRADUAL_MAX, GRADUAL_MIN, gradualPlan, feedLineWords } from "@/lib/feed-deep";
import { Note } from "./kit";
import { ANY_AMOUNT, numberIn, numberProblem } from "@/lib/read-number";

import { need } from "@core/data/need";
import { HorseOptions } from "@/components/horses/horse-options";
const fmt = (ymd: string) => new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

/** Switch a horse from one feed to another in steps, and write each step as a dated feed item. */
export function FeedSwitch({ plans, horses, today }: { plans: FeedPlan[]; horses: { id: string; name: string }[]; today: string }) {
  const [horse, setHorse] = useState(horses[0]?.id ?? "");
  const mine = plans.filter((p) => p.animalId === horse);
  const products = useMemo(() => [...new Map(mine.flatMap((p) => p.items).filter((i) => i.amount != null).map((i) => [i.product.toLowerCase(), i])).values()], [mine]);
  const [oldKey, setOldKey] = useState("");
  const old = products.find((i) => i.product === oldKey) ?? products[0];
  const [days, setDays] = useState(8);
  const [kind, setKind] = useState("grain");
  const [product, setProduct] = useState("");
  const [amount, setAmount] = useState("");
  const [unit, setUnit] = useState("");
  const [start, setStart] = useState(today);
  const [result, run, pending] = useActionState<ActionResult | null, FormData>(gradualAction, null);
  const amt = amount ? numberIn(amount, ANY_AMOUNT) : Number(old?.amount || 0);
  const problem = numberProblem(amount, ANY_AMOUNT);
  const plan = old && amt > 0 ? gradualPlan({ days, start, from: { kind: old.kind, product: old.product, amount: old.amount ?? 0, unit: old.unit }, to: { kind, product: product || "New feed", amount: amt, unit: unit || old.unit } }) : null;
  if (horses.length === 0) return <p className="text-muted">Add a horse and a feed plan first.</p>;
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card className="grid content-start gap-4">
        <h2>Switch feeds slowly</h2>
        <p className="text-muted">A quick change of feed can upset a horse&apos;s gut. This plan swaps the old feed for the new one in equal steps every other day, and puts each step on the feed board.</p>
        <form action={run} className="grid gap-4">
          <Field label="Horse" htmlFor="sw-horse"><Select id="sw-horse" name="horse" value={horse} onChange={(e) => { setHorse(e.target.value); setOldKey(""); }}><HorseOptions horses={horses} /></Select></Field>
          <Field label="Feed to switch away from" htmlFor="sw-old">
            <Select id="sw-old" name="old" value={old?.product ?? ""} onChange={(e) => setOldKey(e.target.value)} required>
              {products.length === 0 && <option value="">No feed with an amount on this horse&apos;s plan</option>}
              {products.map((i) => <option key={i.id} value={i.product}>{feedLineWords(i)}</option>)}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="New feed" htmlFor="sw-new"><TextInput id="sw-new" name="product" required maxLength={120} value={product} onChange={(e) => setProduct(e.target.value)} placeholder="For example: Senior feed" /></Field>
            <Field label="Kind" htmlFor="sw-kind"><Select id="sw-kind" name="kind" value={kind} onChange={(e) => setKind(e.target.value)}>{FEED_KINDS.map((k) => <option key={k} value={k}>{(k[0] ?? "").toUpperCase() + k.slice(1)}</option>)}</Select></Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Full amount of new feed" htmlFor="sw-amt" hint="What the horse gets once the switch is done"><TextInput id="sw-amt" name="amount" inputMode="decimal" maxLength={14} autoComplete="off" required value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={old?.amount != null ? String(old.amount) : ""} />{problem && <p role="alert" className="text-[15px] font-semibold text-error">{problem}</p>}</Field>
            <Field label="Unit" htmlFor="sw-unit"><TextInput id="sw-unit" name="unit" maxLength={20} value={unit} onChange={(e) => setUnit(e.target.value)} placeholder={old?.unit ?? "lb"} /></Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Days" htmlFor="sw-days"><Select id="sw-days" name="days" value={days} onChange={(e) => setDays(Number(e.target.value))}>{Array.from({ length: GRADUAL_MAX - GRADUAL_MIN + 1 }, (_, i) => GRADUAL_MIN + i).map((d) => <option key={d} value={d}>{d} days</option>)}</Select></Field>
            <Field label="Start on" htmlFor="sw-start"><TextInput id="sw-start" name="start" type="date" min={today} value={start} onChange={(e) => setStart(e.target.value)} /></Field>
          </div>
          <Note r={result} />
          <Button type="submit" variant="primary" disabled={pending || !old} className="justify-self-start max-md:w-full">{pending ? "Saving..." : "Write the switch plan"}</Button>
        </form>
      </Card>
      <div className="grid content-start gap-4">
        <Card className="grid gap-2" aria-label="Preview of the switch">
          <h2>Step by step</h2>
          {!plan ? <p className="text-muted">Pick the old feed, name the new one and give its full amount to see the steps.</p> : (
            <>
              <p>New feed makes up {plan.stepPct}% more every other day. All new feed from {fmt(plan.fullNewOn)} (day {plan.fullNewDay}).</p>
              <ol className="divide-y divide-line rounded-[12px] border border-line">
                {Array.from({ length: plan.steps }, (_, k) => k + 1).map((k) => {
                  const rows = plan.rows.filter((r) => r.step === k);
                  const first = need(rows[0], "rows[0]");
                  return (
                    <li key={k} className="px-3 py-2">
                      <p className="font-semibold">{fmt(first.startsOn)}{first.stopsOn ? ` to ${fmt(first.stopsOn)}` : " on"}: {first.pct}% new</p>
                      <p className="text-[15px] text-muted">{rows.map((r) => feedLineWords({ ...r })).join(" + ")}</p>
                    </li>
                  );
                })}
              </ol>
            </>
          )}
        </Card>
        <Card className="grid gap-2">
          <h3 className="text-[16px]">Where this comes from</h3>
          <ul className="grid gap-2 text-[15px]">
            {FEED_SOURCES.filter((s) => s.url !== "https://horsegpt.com").map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.label}</a><span className="block text-muted">{s.supports}</span></li>)}
          </ul>
          <p className="text-[14.5px] text-muted">If your horse has laminitis, insulin resistance or another health problem, ask your vet before changing its feed. This is a plan, not a diagnosis.</p>
        </Card>
      </div>
    </div>
  );
}
