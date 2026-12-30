"use client";
import { useCallback, useId, useMemo, useState, useTransition } from "react";
import { feedsToPlanAction, type ActionResult } from "@/app/(app)/tools/ration/actions";
import { Field, FormNote, Select, TextInput } from "@/components/care/fields";
import { Badge, Button, Icon } from "@core/ui";
import { TIMES, TIME_LABEL } from "@/lib/barn-shared";
import { check, goalPlan, KEEPERS, MARE_NOTE, monthly, needs, NUTRIENT_SOURCES, supply, TYPICAL_FEEDS, type Feed, type FeedKind, type Keeper } from "@/lib/nutrients";
import type { Work } from "@/lib/ration";
import { kgToLb, lbToKg, type WeightUnit } from "@/lib/units";
import { ANY_AMOUNT, FEED_DAY_LB, HORSE_LB, numberIn, numberProblem, rangeIn, type NumberRange } from "@/lib/read-number";
import { NumberField } from "@/components/care/number-field";
import { HorseOptions } from "@/components/horses/horse-options";

type Horse = { id: string; name: string };
type Row = { key: number; preset: string; name: string; kind: FeedKind; amount: string; dm: string; de: string; cp: string; nsc: string; ca: string; p: string; price: string; pack: string };
const blank = (key: number): Row => ({ key, preset: "", name: "", kind: "hay", amount: "", dm: "", de: "", cp: "", nsc: "", ca: "", p: "", price: "", pack: "" });
const n = (s: string) => (s.trim() === "" || !Number.isFinite(Number(s)) ? null : Number(s));
const PCT: NumberRange = { min: 0, max: 100 }, MCAL: NumberRange = { min: 0, max: 5 }, WEEKS: NumberRange = { min: 1, max: 104, whole: true };
const RANGES = { dm: PCT, de: MCAL, cp: PCT, nsc: PCT, ca: PCT, p: PCT, pack: ANY_AMOUNT } as const;
const f1 = (x: number) => (Math.round(x * 10) / 10).toLocaleString("en-US");
const money = (x: number) => x.toLocaleString("en-US", { style: "currency", currency: "USD" });
const TONE = { under: "warn", ok: "ok", over: "warn" } as const;
const WORD = { under: "Under", ok: "OK", over: "Over" } as const;

/** Nutrient math on top of the ration ranges: what the horse needs (NRC 2007) against what your hay and feeds supply. */
export function NutrientCheck({ weightLb, work, meals, horses, unit }: { weightLb: number; work: Work; meals: number; horses: Horse[]; unit: WeightUnit }) {
  const id = useId();
  const toLb = useCallback((x: number) => (unit === "kg" ? kgToLb(x) : x), [unit]);
  const [keeper, setKeeper] = useState<Keeper>("average");
  const [sensitive, setSensitive] = useState(false);
  const [mare, setMare] = useState(false);
  const [goal, setGoal] = useState<"hold" | "gain" | "lose">("hold");
  const [target, setTarget] = useState("");
  const [weeks, setWeeks] = useState("12");
  const [rows, setRows] = useState<Row[]>([{ ...blank(1), preset: "grass_hay" }]);
  const [horse, setHorse] = useState(horses[0]?.id ?? "");
  const [times, setTimes] = useState<string[]>(["morning", "evening"]);
  const [note, setNote] = useState<ActionResult | null>(null);
  const [pending, start] = useTransition();
  const [seq, setSeq] = useState(2);

  // Fill a row from a typical feed the first time it is picked.
  const withPreset = (r: Row, key: string): Row => {
    const t = TYPICAL_FEEDS.find((x) => x.key === key);
    if (!t) return { ...r, preset: key };
    return { ...r, preset: key, name: t.name.replace(/ \(.*\)$/, ""), kind: t.kind, dm: String(t.dmPct), de: String(t.deMcalLb), cp: String(t.cpPct), nsc: t.nscPct == null ? "" : String(t.nscPct), ca: String(t.caPct), p: String(t.pPct) };
  };
  const upd = (key: number, p: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...p } : r)));
  const day = useMemo(() => (unit === "kg" ? rangeIn(FEED_DAY_LB, lbToKg) : FEED_DAY_LB), [unit]);
  const unclear = useCallback((r: Row) => !!numberProblem(r.amount, day) || (Object.keys(RANGES) as (keyof typeof RANGES)[]).some((k) => !!numberProblem(r[k], RANGES[k])), [day]);
  const feeds: Feed[] = useMemo(() => rows.flatMap((r) => {
    const get = (s: string, range: NumberRange) => { const v = numberIn(s, range); return Number.isNaN(v) ? null : v; };
    const amount = get(r.amount, day), dm = get(r.dm, PCT), de = get(r.de, MCAL), cp = get(r.cp, PCT), ca = get(r.ca, PCT), p = get(r.p, PCT);
    if (unclear(r) || amount == null || amount <= 0 || dm == null || de == null || cp == null || ca == null || p == null) return [];
    const price = n(r.price), pack = get(r.pack, ANY_AMOUNT);
    return [{ name: r.name.trim() || "Feed", kind: r.kind, lbPerDay: toLb(amount), dmPct: dm, deMcalLb: de, cpPct: cp, nscPct: get(r.nsc, PCT), caPct: ca, pPct: p, price: price != null && pack ? price : null, packageLb: price != null && pack ? toLb(pack) : null }];
  }), [rows, toLb, day, unclear]);
  const incomplete = rows.filter((r) => r.amount.trim() !== "" && numberIn(r.amount, day) !== 0).length - feeds.length;

  const base = needs(weightLb, work, keeper);
  const goalRange = unit === "kg" ? rangeIn(HORSE_LB, lbToKg) : HORSE_LB;
  const gp = goal === "hold" ? null : goalPlan(weightLb, toLb(numberIn(target, goalRange)), numberIn(weeks, WEEKS), work, keeper);
  // Nothing is shown as OK while a feed or a goal number is missing or unclear.
  const held = incomplete > 0 || rows.some(unclear) || (goal !== "hold" && !!(numberProblem(target, goalRange) || numberProblem(weeks, WEEKS)));
  const need = gp && gp.ok ? { ...base, deMcal: gp.deMcal } : base;
  const s = supply(feeds);
  const c = check(need, s, { weightLb, sensitive: sensitive || keeper === "easy" });
  const perMonth = monthly(s.costPerDay);
  const label = (lb: number) => (unit === "kg" ? `${f1(lbToKg(lb))} kg` : `${f1(lb)} lb`);

  return (
    <section aria-label="Nutrient check" className="grid gap-4 rounded-[16px] border border-line bg-card p-4 md:p-6" id="nutrients">
      <h2>Nutrient check</h2>
      <p className="text-[15.5px] text-muted">Enter your hay and feeds, and see energy, protein, calcium, phosphorus and sugar against what a {label(weightLb)} horse needs (NRC 2007).</p>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Type of horse" htmlFor={`${id}-k`} hint={KEEPERS.find((k) => k.key === keeper)?.hint}><Select id={`${id}-k`} value={keeper} onChange={(e) => setKeeper(e.target.value as Keeper)}>{KEEPERS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}</Select></Field>
        <div className="grid content-end gap-1">
          <label className="flex min-h-12 items-center gap-3"><input type="checkbox" className="h-5 w-5" checked={sensitive || keeper === "easy"} disabled={keeper === "easy"} onChange={(e) => setSensitive(e.target.checked)} />Check sugar (overweight, laminitis or insulin resistance)</label>
          <label className="flex min-h-12 items-center gap-3"><input type="checkbox" className="h-5 w-5" checked={mare} onChange={(e) => setMare(e.target.checked)} />Mare in foal or in milk, or a growing horse</label>
        </div>
      </div>

      {mare ? (
        <p className="flex items-start gap-2 rounded-[12px] border border-gold-line bg-gold-soft p-3 text-[15.5px]"><Icon name="alert" size={18} className="mt-0.5 shrink-0" />{MARE_NOTE}</p>
      ) : (
        <>
          <fieldset className="grid gap-3 rounded-[12px] border border-line bg-side p-3">
            <legend className="px-1 font-semibold">Weight goal</legend>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Goal" htmlFor={`${id}-g`}><Select id={`${id}-g`} value={goal} onChange={(e) => setGoal(e.target.value as typeof goal)}><option value="hold">Keep the weight</option><option value="gain">Gain weight</option><option value="lose">Lose weight</option></Select></Field>
              {goal !== "hold" && <>
                <NumberField id={`${id}-t`} label={`Target weight (${unit})`} value={target} set={setTarget} range={goalRange} />
                <NumberField id={`${id}-w`} label="Over how many weeks" value={weeks} set={setWeeks} range={WEEKS} />
              </>}
            </div>
            {gp && !gp.ok && !Number.isNaN(numberIn(target, goalRange)) && <p role="alert">{gp.error}</p>}
            {gp && gp.ok && gp.mode !== "hold" && (
              <div className="text-[15.5px]" aria-live="polite">
                <p className="font-semibold" data-testid="goal-result">{gp.mode === "gain" ? "Gain" : "Lose"} about {label(Math.abs(gp.kgChange) * 2.2046226218)}: that is about {gp.bcsPoints.low} to {gp.bcsPoints.high} body condition points. Energy target {gp.deMcal} Mcal a day ({gp.extraMcal > 0 ? "+" : ""}{gp.extraMcal} from maintenance).</p>
                <ul className="list-disc pl-6">{gp.notes.map((x) => <li key={x}>{x}</li>)}</ul>
              </div>
            )}
          </fieldset>

          <div className="grid gap-3">
            <h3 className="text-[17px] font-bold">What the horse eats in a day</h3>
            {rows.map((r, i) => (
              <div key={r.key} className="grid gap-3 rounded-[12px] border border-line bg-side p-3" data-testid="feed-row">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Pick a typical feed, or fill in your own" htmlFor={`${id}-p${r.key}`}>
                    <Select id={`${id}-p${r.key}`} value={r.preset} onChange={(e) => setRows(rows.map((x) => (x.key === r.key ? withPreset(x, e.target.value) : x)))}>
                      <option value="">My own feed</option>{TYPICAL_FEEDS.map((t) => <option key={t.key} value={t.key}>{t.name}</option>)}
                    </Select>
                  </Field>
                  <Field label="Name" htmlFor={`${id}-n${r.key}`}><TextInput id={`${id}-n${r.key}`} value={r.name} maxLength={120} onChange={(e) => upd(r.key, { name: e.target.value })} placeholder="Coastal hay, Brand X pellets" /></Field>
                  <Field label="Kind" htmlFor={`${id}-kd${r.key}`}><Select id={`${id}-kd${r.key}`} value={r.kind} onChange={(e) => upd(r.key, { kind: e.target.value as FeedKind })}><option value="hay">Hay or forage</option><option value="grain">Grain or concentrate</option><option value="supplement">Supplement</option><option value="other">Other</option></Select></Field>
                  <NumberField id={`${id}-a${r.key}`} label={`Amount a day (${unit}, as fed)`} value={r.amount} set={(v) => upd(r.key, { amount: v })} range={day} />
                </div>
                {(r.preset === "" || r.name !== "") && (
                  <details open={r.preset === ""}>
                    <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-teal">Nutrient numbers (per pound of dry matter, from a hay test or the feed tag)</summary>
                    <div className="mt-2 grid grid-cols-2 gap-3 md:grid-cols-3">
                      {([["dm", "Dry matter % (as fed)"], ["de", "Energy, Mcal per lb"], ["cp", "Protein %"], ["nsc", "Sugar + starch (NSC) %"], ["ca", "Calcium %"], ["p", "Phosphorus %"]] as const).map(([k, lab]) => (
                        <NumberField key={k} id={`${id}-${k}${r.key}`} label={lab} value={r[k]} set={(v) => upd(r.key, { [k]: v })} range={RANGES[k]} />
                      ))}
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <Field label="Price of one bag or bale ($)" htmlFor={`${id}-pr${r.key}`}><TextInput id={`${id}-pr${r.key}`} type="number" inputMode="decimal" step="any" min={0} value={r.price} onChange={(e) => upd(r.key, { price: e.target.value })} /></Field>
                      <NumberField id={`${id}-pk${r.key}`} label={`What it weighs (${unit})`} value={r.pack} set={(v) => upd(r.key, { pack: v })} range={ANY_AMOUNT} />
                    </div>
                  </details>
                )}
                {i > 0 && <Button size="sm" variant="ghost" icon="trash" onClick={() => setRows(rows.filter((x) => x.key !== r.key))} className="justify-self-start">Remove this feed</Button>}
              </div>
            ))}
            {rows.length < 8 && <Button icon="plus" onClick={() => { setRows([...rows, blank(seq)]); setSeq(seq + 1); }} className="justify-self-start max-md:w-full">Add a feed</Button>}
            {incomplete > 0 && <p className="text-[15px] text-muted">{incomplete} {incomplete === 1 ? "feed is" : "feeds are"} not counted yet: it needs an amount and the dry matter, energy, protein, calcium and phosphorus numbers.</p>}
          </div>

          {held && <p role="status" className="notice">Finish or fix the numbers above first. Results stay hidden until every feed is counted.</p>}

          {!held && feeds.length > 0 && (
            <div className="grid gap-3" aria-live="polite" data-testid="nutrient-results">
              <h3 className="text-[17px] font-bold">Supply against what the horse needs</h3>
              <ul className="grid gap-2">
                {c.rows.map((r) => (
                  <li key={r.key} className="grid gap-0.5 rounded-[12px] border border-line bg-side p-3" data-testid={`row-${r.key}`}>
                    <span className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold">{r.label}</span><Badge tone={TONE[r.status]}>{WORD[r.status]}</Badge></span>
                    <span className="num text-[18px] font-bold">{f1(r.have)} of {f1(r.need)} {r.unit} ({r.pct}%)</span>
                    <span className="text-[15px] text-muted">{r.plain}</span>
                  </li>
                ))}
                <li className="grid gap-0.5 rounded-[12px] border border-line bg-side p-3"><span className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold">Calcium to phosphorus</span><Badge tone={c.caP.status === "low" ? "warn" : c.caP.status === "unknown" ? "neutral" : "ok"}>{c.caP.status === "low" ? "Too low" : c.caP.status === "unknown" ? "?" : "OK"}</Badge></span><span className="text-[15px]">{c.caP.plain}</span></li>
                <li className="grid gap-0.5 rounded-[12px] border border-line bg-side p-3"><span className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold">Sugar and starch (NSC)</span><Badge tone={c.nsc.status === "high" ? "danger" : c.nsc.status === "border" ? "warn" : c.nsc.status === "ok" ? "ok" : "neutral"}>{{ ok: "OK", border: "On the line", high: "Too high", unknown: "Can't tell", off: "Not checked" }[c.nsc.status]}</Badge></span><span className="text-[15px]">{c.nsc.plain}</span></li>
                <li className="grid gap-0.5 rounded-[12px] border border-line bg-side p-3"><span className="font-semibold">Salt</span><span className="num text-[18px] font-bold">{base.saltG.low === base.saltG.high ? `${base.saltG.low}` : `${base.saltG.low} to ${base.saltG.high}`} g a day</span><span className="text-[15px] text-muted">About {f1(base.saltG.low / 28.35)}{base.saltG.low === base.saltG.high ? "" : ` to ${f1(base.saltG.high / 28.35)}`} oz of plain salt, more in hot weather when the horse sweats. Older figure (NRC 1989).</span></li>
              </ul>
              {c.warnings.length > 0 && <ul className="grid gap-2">{c.warnings.map((x) => <li key={x} className="flex items-start gap-2 rounded-[12px] border border-gold-line bg-gold-soft p-3 text-[15px]"><Icon name="alert" size={18} className="mt-0.5 shrink-0" />{x}</li>)}</ul>}
              <div className="rounded-[12px] border border-line bg-side p-3" data-testid="cost">
                <p className="font-semibold">Cost</p>
                {s.costPerDay == null ? <p className="text-[15px] text-muted">Add a bag or bale price and weight to a feed to see the cost.</p> : <p className="num text-[18px] font-bold">{money(s.costPerDay)} a day, about {money(perMonth ?? 0)} a month</p>}
                {s.costPerDay != null && s.costMissing.length > 0 && <p className="text-[15px] text-muted">Not counted (no price): {s.costMissing.join(", ")}.</p>}
              </div>
            </div>
          )}

          {!held && feeds.length > 0 && (
            <div className="grid gap-3 border-t border-line pt-4">
              <h3 className="text-[17px] font-bold">Save these feeds to the feed plan</h3>
              {horses.length === 0 ? <p className="text-muted">Add a horse first, then you can save this.</p> : (
                <>
                  <Field label="Horse" htmlFor={`${id}-sh`}><Select id={`${id}-sh`} value={horse} onChange={(e) => setHorse(e.target.value)}><HorseOptions horses={horses} /></Select></Field>
                  <fieldset className="flex flex-wrap gap-2"><legend className="mb-1 font-semibold">Feedings</legend>
                    {TIMES.map((t) => (<label key={t} className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-[12px] border-[1.5px] border-line px-3 has-[:checked]:border-teal has-[:checked]:bg-teal-soft"><input type="checkbox" className="h-5 w-5" checked={times.includes(t)} onChange={(e) => setTimes(e.target.checked ? [...times, t] : times.filter((x) => x !== t))} />{TIME_LABEL[t]}</label>))}
                  </fieldset>
                  <p className="text-[15px] text-muted">Each day&apos;s amount is split evenly over the feedings you tick ({meals} meals a day above is only for the ranges). The nutrient numbers are saved with each item.</p>
                  <FormNote result={note} />
                  <Button variant="primary" icon="check" disabled={pending} className="justify-self-start max-md:w-full" onClick={() => start(async () => setNote(await feedsToPlanAction(horse, feeds, times)))}>{pending ? "Saving..." : "Save to feed plan"}</Button>
                </>
              )}
            </div>
          )}
        </>
      )}
      <details className="text-[14.5px] text-muted"><summary className="min-h-11 cursor-pointer py-2 font-semibold text-teal">Where these numbers come from</summary>
        <ul className="grid gap-2 pl-5">{NUTRIENT_SOURCES.map((x) => <li key={x.href}><a href={x.href} target="_blank" rel="noopener noreferrer">{x.label}</a>. {x.supports} ({x.checked})</li>)}</ul>
      </details>
    </section>
  );
}
