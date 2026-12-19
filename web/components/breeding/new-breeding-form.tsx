"use client";
import Link from "next/link";
import { useActionState, useId, useState, useTransition } from "react";
import { createBreedingAction, type BreedingResult } from "@/app/(app)/breeding/actions";
import { findAnyHorseAction, findStallionsAction, type StallionHit } from "@/app/(app)/breeding/actions-lookup";
import { Button } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { Icon } from "@core/ui/icons";
import { Field, FormNote, Select, TextArea, TextInput } from "@/components/care/fields";

export type Option = { id: string; label: string };
export type PickedStallion = { ref: string; name: string; line: string; source: "mine" | "directory" | "registry" | "typed" };

const METHODS: [string, string][] = [
  ["live_cover", "Live cover"], ["fresh_cooled", "Fresh cooled"], ["frozen", "Frozen"], ["ai_on_farm", "AI on the farm"], ["embryo_transfer", "Embryo transfer"], ["icsi", "ICSI"],
];

const radioCard = "flex min-h-14 cursor-pointer items-center gap-3 rounded-[14px] border-[1.5px] border-line bg-card px-4 py-2.5 has-[:checked]:border-teal has-[:checked]:bg-teal-soft has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-teal";

/** Track a breeding: mare, stallion (mine, a member's, the registry, or typed), method and dates. */
export function NewBreedingForm({ mares, stallions, defaultMare, defaultMareName, defaultDate, preset, today, thisYear }: {
  mares: Option[]; stallions: Option[]; defaultMare?: string | null; defaultMareName?: string; defaultDate?: string | null; preset?: PickedStallion | null; today: string; thisYear: number;
}) {
  const id = useId();
  const [result, run, pending] = useActionState<BreedingResult, FormData>(async (prev, fd) => {
    try { return await createBreedingAction(prev, fd); } catch (e) {
      if (e && typeof e === "object" && "digest" in e) throw e;
      return { ok: false, message: "No signal, or the server didn't answer. Nothing was saved: try again when you're back online." };
    }
  }, null);
  const [mare, setMare] = useState(defaultMare && mares.some((m) => m.id === defaultMare) ? defaultMare : defaultMareName ? "" : mares[0]?.id ?? "");
  const [picked, setPicked] = useState<PickedStallion | null>(preset ?? (stallions.length === 0 ? null : null));
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<StallionHit[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [searching, startSearch] = useTransition();
  const [mareTyped, setMareTyped] = useState(defaultMareName ?? "");
  const [mq, setMq] = useState("");
  const [mHits, setMHits] = useState<{ ref: string; name: string; line: string }[] | null>(null);
  const [mSearching, startMare] = useTransition();
  const findMare = () => startMare(async () => {
    try { const r = await findAnyHorseAction(mq); setMHits(r.hits); } catch { setMHits([]); }
  });
  const [typed, setTyped] = useState(preset?.source === "typed" ? preset.name : "");
  const [method, setMethod] = useState("");
  const [dates, setDates] = useState<string[]>([defaultDate ?? ""]);

  const find = () => startSearch(async () => {
    try {
      const r = await findStallionsAction(q);
      setHits(r.hits); setProblem(r.problem);
    } catch { setHits([]); setProblem("No signal: the search didn't run. Type his name below instead."); }
  });
  const request = picked?.source === "directory";
  const stallionValue = picked && picked.source !== "typed" ? `${picked.ref}|${picked.name}` : "";

  return (
    <form action={run} className="grid gap-6">
      <fieldset className="grid gap-3">
        <legend className="mb-2 text-[19px] font-bold">1. The mare</legend>
        {mares.length > 0 && (
          <Field label="Mare" htmlFor={`${id}-mare`}>
            <Select id={`${id}-mare`} name="mare" value={mare} onChange={(e) => setMare(e.target.value)}>
              {mares.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              <option value="">Not one of my horses (type her name)</option>
            </Select>
          </Field>
        )}
        {(!mares.length || mare === "") && (
          <>
            <div className="grid gap-2">
              <label htmlFor={`${id}-mq`} className="text-[15px] font-semibold">Search for any mare</label>
              <div className="flex gap-2">
                <TextInput id={`${id}-mq`} value={mq} onChange={(e) => setMq(e.target.value)} placeholder="Registered name" autoComplete="off"
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); findMare(); } }} />
                <Button variant="secondary" icon="search" onClick={findMare} disabled={mSearching || mq.trim().length < 2}>{mSearching ? "Finding…" : "Find"}</Button>
              </div>
              <div aria-live="polite" className="grid gap-2">
                {mHits && !mHits.length && <p className="text-[15px]">No horse by that name. Type her name below.</p>}
                {mHits?.map((h) => (
                  <button key={h.ref} type="button" onClick={() => { setMareTyped(h.name); setMHits(null); setMq(""); }}
                    className="flex min-h-14 items-center gap-3 rounded-[14px] border-[1.5px] border-line bg-card px-4 py-2.5 text-left hover:bg-soft">
                    <span className="min-w-0 flex-1"><span className="block font-semibold long-text">{h.name}</span><span className="block text-[14px] text-muted long-text">{h.line}</span></span>
                  </button>
                ))}
              </div>
            </div>
            <Field label="Mare's name" htmlFor={`${id}-mare-name`} hint={request ? "For a booking request she can be any mare." : "Pick from the search above or type it. Not in My horses yet? We add her for you (only you see her)."}>
              <TextInput id={`${id}-mare-name`} name="mare_name" value={mareTyped} onChange={(e) => setMareTyped(e.target.value)} maxLength={120} autoComplete="off" aria-describedby={`${id}-mare-name-hint`} />
            </Field>
          </>
        )}
        <p className="text-[15px]"><Link href="/horses" className="font-semibold underline">Add a horse of mine</Link> to pick her from the list next time.</p>
      </fieldset>

      <fieldset className="grid gap-3">
        <legend className="mb-2 text-[19px] font-bold">2. The stallion</legend>
        <input type="hidden" name="stallion" value={stallionValue} />
        {picked && picked.source !== "typed" ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border-[1.5px] border-teal bg-teal-soft px-4 py-3">
            <div className="min-w-0">
              <p className="font-semibold long-text">{picked.name}</p>
              <p className="text-[15px] text-muted long-text">{picked.line}</p>
            </div>
            <Button size="sm" variant="secondary" onClick={() => setPicked(null)}>Change</Button>
          </div>
        ) : (
          <>
            {stallions.length > 0 && (
              <div className="grid gap-2" role="group" aria-label="My stallions">
                <p className="text-[15px] font-semibold">My stallions</p>
                {stallions.map((s) => (
                  <Button key={s.id} variant="secondary" className="justify-start" onClick={() => setPicked({ ref: `a:${s.id}`, name: s.label, line: "Your stallion", source: "mine" })}>
                    <Icon name="horse" size={20} />{s.label}
                  </Button>
                ))}
              </div>
            )}
            <div className="grid gap-2">
              <label htmlFor={`${id}-q`} className="text-[15px] font-semibold">Find a stallion</label>
              <div className="flex gap-2">
                <TextInput id={`${id}-q`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Registered name" autoComplete="off"
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); find(); } }} />
                <Button variant="secondary" icon="search" onClick={find} disabled={searching || q.trim().length < 2}>{searching ? "Finding…" : "Find"}</Button>
              </div>
              <p className="text-[14px] text-muted">Members&apos; stallions standing at stud, then every sire in our horse records.</p>
              <div aria-live="polite" className="grid gap-2">
                {problem && <p className="text-[15px]">{problem}</p>}
                {hits && !hits.length && !problem && <p className="text-[15px]">No stallion by that name. Type his name below.</p>}
                {hits?.map((h) => (
                  <button key={h.ref} type="button" onClick={() => setPicked({ ...h, source: h.source })}
                    className="flex min-h-14 items-center gap-3 rounded-[14px] border-[1.5px] border-line bg-card px-4 py-2.5 text-left hover:bg-soft">
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold long-text">{h.name}</span>
                      <span className="block text-[14px] text-muted long-text">{h.line}</span>
                    </span>
                    <span className="text-[14px] font-semibold text-teal-dark">{h.source === "directory" ? "Standing" : "Registry"}</span>
                  </button>
                ))}
              </div>
            </div>
            <Field label="Or type his name" htmlFor={`${id}-sname`}>
              <TextInput id={`${id}-sname`} name="stallion_name" value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={120} autoComplete="off" />
            </Field>
          </>
        )}
        {request && <p className="rounded-[12px] border border-line bg-side px-3 py-2 text-[15px]">This stallion stands with a member. Saving sends them a booking request; you keep tracking her here.</p>}
      </fieldset>

      <fieldset className="grid gap-3">
        <legend className="mb-2 text-[19px] font-bold">3. How and when</legend>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Method">
          {METHODS.map(([k, label]) => (
            <label key={k} className={radioCard}>
              <input type="radio" name="method" value={k} checked={method === k} onChange={() => setMethod(k)} className="h-5 w-5 accent-[var(--color-teal)]" />
              <span className="font-semibold">{label}</span>
            </label>
          ))}
        </div>
        <div className="grid gap-2">
          {dates.map((d, i) => (
            <Field key={i} label={i === 0 ? "Bred on" : `Bred again on`} htmlFor={`${id}-d${i}`} hint={i === 0 ? "Leave empty if she's booked but not bred yet. The due date counts from the last date." : undefined}>
              <TextInput id={`${id}-d${i}`} name="bred_on" type="date" max={today} value={d} onChange={(e) => setDates(dates.map((x, j) => (j === i ? e.target.value : x)))}
                aria-describedby={i === 0 ? `${id}-d${i}-hint` : undefined} />
            </Field>
          ))}
          {dates.length < 6 && <Button size="sm" variant="ghost" icon="plus" className="justify-self-start" onClick={() => setDates([...dates, ""])}>Add another date</Button>}
        </div>
      </fieldset>

      <details className="rounded-[16px] border border-line bg-card">
        <summary className="flex min-h-14 cursor-pointer items-center px-4 font-semibold md:px-5">More: season, stud fee, recipient mare, notes</summary>
        <div className="grid gap-4 border-t border-line px-4 py-4 md:grid-cols-2 md:px-5">
          <Field label="Season" htmlFor={`${id}-season`}>
            <Select id={`${id}-season`} name="season" defaultValue={String(thisYear)}>
              {[thisYear + 1, thisYear, thisYear - 1].map((y) => <option key={y} value={y}>{y}</option>)}
            </Select>
          </Field>
          <Field label="Stud fee (optional)" htmlFor={`${id}-fee`} hint="In dollars. Your own record: HorseGPT doesn't take payment.">
            <TextInput id={`${id}-fee`} name="fee" inputMode="decimal" maxLength={12} aria-describedby={`${id}-fee-hint`} />
          </Field>
          <Field label="Recipient mare (embryo transfer)" htmlFor={`${id}-rec`} className={cx(method !== "embryo_transfer" && "md:col-span-1")}>
            <TextInput id={`${id}-rec`} name="recipient_name" maxLength={120} autoComplete="off" />
          </Field>
          <Field label="Notes" htmlFor={`${id}-notes`} className="md:col-span-2">
            <TextArea id={`${id}-notes`} name="notes" maxLength={2000} />
          </Field>
        </div>
      </details>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary" icon="check" disabled={pending}>{pending ? "Saving…" : request ? "Send booking request" : "Start tracking"}</Button>
      </div>
      <FormNote result={result} />
    </form>
  );
}
