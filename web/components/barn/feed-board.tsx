"use client";
import { type ReactNode, useOptimistic, useState, useTransition } from "react";
import { addFeedItemAction, feedTickAction, type ActionResult } from "@/app/(app)/barn/actions";
import { changeFeedAction, stopFeedAction } from "@/app/(app)/barn/feed/actions";
import { Field, Select, TextInput } from "@/components/care/fields";
import { Badge, Button, EmptyState, Icon } from "@core/ui";
import { cx } from "@core/ui/cx";
import { FEED_KINDS, TIMES, TIME_LABEL, type BoardRow, type FeedLine, type FeedPlan } from "@/lib/barn-shared";
import { Bar } from "@/components/riding/dialog";
import { FormDialog, Note } from "./kit";
import { sendOrKeep, useTick } from "@features/barn-manager";
import { useFeedOrder } from "./feed-order";
import { ButtonLink } from "@core/ui";

import { feedLineWords } from "@/lib/feed-deep";
import { need } from "@core/data/need";
import { HorseOptions } from "@/components/horses/horse-options";
/** Extra facts for the board: who fed and when, which feedings are late, and what changed in the last 3 days (by plan id). */
export type BoardInfo = { fedBy: Record<string, string>; late: string[]; changes: Record<string, { text: string; tone: string }[]> };

type Horse = { id: string; name: string };

/** The whole-barn feed board: each feeding, each horse, what it gets, one tap to tick it. */
export function FeedBoard({ rows, hasPlans, info, placeOf }: { rows: BoardRow[]; hasPlans: boolean; info?: BoardInfo; placeOf?: Record<string, number> }) {
  const tickOf = useTick();
  const [shown, change] = useOptimistic(rows.map((r) => ({ ...r, ticked: tickOf(`feed:${r.planId}`, r.ticked) })), (cur: BoardRow[], c: { plan: string; on: boolean }) => cur.map((r) => (r.planId === c.plan ? { ...r, ticked: c.on } : r)));
  const [, start] = useTransition();
  const [note, setNote] = useState<ActionResult | null>(null);
  const toggle = (r: BoardRow, on: boolean) => start(async () => {
    change({ plan: r.planId, on });
    const res = await sendOrKeep({ kind: "feed", target: `feed:${r.planId}`, label: `${r.name}, ${TIME_LABEL[r.time]}`, args: { plan: r.planId, on }, on }, () => feedTickAction(r.planId, on, null));
    setNote(res.ok ? null : res);
  });
  const [ordered, picker] = useFeedOrder(shown, placeOf);
  const times = TIMES.filter((t) => shown.some((r) => r.time === t));
  if (rows.length === 0) {
    return (
      <EmptyState icon="newsfeed" title="No feedings on the board yet"
        body={hasPlans ? "Your feed plans have no horses in your barn yet." : "Set up what each horse gets at each feeding, and the board shows the whole barn here for you to tick off."}
        action={{ label: "Set up feed plans", href: "/barn/feed?view=plans" }} />
    );
  }
  return (
    <div className="grid gap-6">
      <Note r={note} />
      {picker}
      <div className="flex flex-wrap gap-2">
        <ButtonLink href="/barn/feed?view=tv" icon="eye">Aisle TV screen</ButtonLink>
        <ButtonLink href="/print/barn-feed?view=sheet" icon="doc">Print the feed chart</ButtonLink>
        <ButtonLink href="/print/barn-feed?view=cards" icon="doc">Print stall cards</ButtonLink>
        <ButtonLink href="/barn/feed?view=switch" icon="newsfeed">Switch feeds slowly</ButtonLink>
      </div>
      {times.map((t) => {
        const list = ordered.filter((r) => r.time === t);
        const done = list.filter((r) => r.ticked).length;
        return (
          <section key={t} aria-labelledby={`b-${t}`} className="grid gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <h2 id={`b-${t}`} className="text-[19px]">{TIME_LABEL[t]}</h2>
              <p className="num text-[15px] text-muted" data-testid={`fed-${t}`}>{done} of {list.length} fed</p>
              {done === list.length && <Badge tone="ok"><Icon name="check" size={14} />All fed</Badge>}
            </div>
            <Bar pct={(done / list.length) * 100} label={`${TIME_LABEL[t]}: ${done} of ${list.length} fed`} tone={done === list.length ? "ok" : "teal"} />
            <ul className="grid gap-2 lg:grid-cols-2">
              {list.map((r) => (
                <li key={r.planId}>
                  <button type="button" role="checkbox" aria-checked={r.ticked} aria-label={`${r.name}, ${TIME_LABEL[t]}`} onClick={() => toggle(r, !r.ticked)}
                    className={cx("flex min-h-16 w-full items-center gap-3 rounded-[14px] border-[1.5px] px-3.5 py-2 text-left transition-colors", r.ticked ? "border-[#B9D8BF] bg-ok-soft" : info?.late.includes(r.planId) ? "border-[#D9A5A0] bg-[#FBEDEC] hover:bg-[#F8E1DF]" : "border-line bg-card hover:bg-soft")}>
                    <span aria-hidden="true" className={cx("grid h-8 w-8 shrink-0 place-items-center rounded-[9px] border-2", r.ticked ? "border-ok bg-ok text-white" : "border-line bg-white")}>{r.ticked && <Icon name="check" size={20} />}</span>
                    <span className="min-w-0 flex-1">
                      <span className={cx("block text-[17px] font-semibold long-text", r.ticked && "text-muted")}>{r.name}</span>
                      <span className="block text-[15px] text-muted long-text">{r.items.length ? r.items.map(feedLineWords).join(" · ") : "Nothing on the plan today"}</span>
                      {(info?.changes[r.planId] ?? []).map((c) => <span key={c.text} className="block text-[15px] font-semibold text-gold-ink long-text">{c.text}</span>)}
                      {r.ticked && info?.fedBy[r.planId] && <span className="block text-[14px] text-ok">Fed by {info.fedBy[r.planId]}</span>}
                      {!r.ticked && info?.late.includes(r.planId) && <span className="block text-[14px] font-semibold text-[#92261A]">Not fed yet, and it is past its time</span>}
                    </span>
                    {r.ticked && <span className="text-[14px] font-semibold text-ok">Fed</span>}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/** Feed plans: what each horse gets at each feeding. */
export function FeedPlans({ plans, horses, units = [], slots = {} }: { plans: (FeedPlan & { upcoming?: number })[]; horses: Horse[]; units?: readonly string[]; slots?: Record<string, ReactNode> }) {
  const [note, setNote] = useState<ActionResult | null>(null);
  const [adding, setAdding] = useState<string | "any" | null>(null);
  const [, start] = useTransition();
  const [changing, setChanging] = useState<FeedPlan["items"][number] | null>(null);
  const remove = (id: string) => start(async () => setNote(await stopFeedAction(id)));
  if (horses.length === 0) return <EmptyState icon="horse" title="Add a horse first" body="Feed plans belong to a horse." action={{ label: "Add a horse", href: "/horses" }} />;
  return (
    <div className="grid gap-5">
      <div><Button variant="primary" icon="plus" onClick={() => setAdding("any")} className="max-md:w-full">Add feed</Button></div>
      <datalist id="feed-units">{units.map((u) => <option key={u} value={u} />)}</datalist>
      <Note r={note} />
      <ul className="grid gap-3 lg:grid-cols-2">
        {horses.map((h) => {
          const mine = plans.filter((p) => p.animalId === h.id);
          return (
            <li key={h.id} className="grid content-start gap-2 rounded-[16px] border border-line bg-card p-4" aria-label={h.name}>
              <div className="flex items-center gap-2"><h2 className="min-w-0 flex-1 text-[18px] long-text">{h.name}</h2>
                <Button size="sm" icon="plus" onClick={() => setAdding(h.id)} aria-label={`Add feed for ${h.name}`}>Add</Button></div>
              {mine.length === 0 ? <p className="text-muted">No feed plan yet.</p> : TIMES.filter((t) => mine.some((p) => p.time === t)).map((t) => (
                <div key={t}>
                  <h3 className="text-[15px] text-muted">{TIME_LABEL[t]}</h3>
                  <ul className="divide-y divide-line rounded-[12px] border border-line">
                    {(mine.find((p) => p.time === t)?.items ?? []).map((i) => (
                      <li key={i.id} className="flex min-h-12 flex-wrap items-center gap-2 px-3 py-1">
                        <span className="min-w-0 flex-1 basis-40 long-text">{feedLineWords(i)}</span>
                        {slots[i.id]}
                        <Button size="sm" variant="ghost" onClick={() => setChanging(i)} aria-label={`Change ${i.product} for ${h.name}, ${TIME_LABEL[t]}`}>Change</Button>
                        <Button size="sm" variant="ghost" onClick={() => remove(i.id)} aria-label={`Remove ${i.product} from ${h.name}, ${TIME_LABEL[t]}`}>Remove</Button>
                      </li>
                    ))}
                    {(mine.find((p) => p.time === t)?.items.length ?? 0) === 0 && <li className="px-3 py-2 text-muted">Nothing yet.</li>}
                  </ul>
                  {(mine.find((p) => p.time === t)?.upcoming ?? 0) > 0 && <p className="mt-1 text-[14.5px] text-muted">{mine.find((p) => p.time === t)?.upcoming} dated steps are still to come (a slow switch).</p>}
                </div>
              ))}
            </li>
          );
        })}
      </ul>
      <FormDialog open={changing !== null} onClose={() => setChanging(null)} title="Change this feed" action={changeFeedAction} submitLabel="Save change" onDone={(r) => { setNote(r); setChanging(null); }}>
        {changing && (
          <>
            <input type="hidden" name="id" value={changing.id} />
            <p className="text-muted">The old amount stops yesterday and the new one starts today. The feed board shows what changed for 3 days.</p>
            <Field label="Kind" htmlFor="ch-kind"><Select id="ch-kind" name="kind" defaultValue={changing.kind}>{FEED_KINDS.map((k) => <option key={k} value={k}>{(k[0] ?? "").toUpperCase() + k.slice(1)}</option>)}</Select></Field>
            <Field label="What" htmlFor="ch-product"><TextInput id="ch-product" name="product" required maxLength={120} defaultValue={changing.product} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Amount" htmlFor="ch-amount"><TextInput id="ch-amount" name="amount" type="number" inputMode="decimal" min={0} step="any" defaultValue={changing.amount ?? ""} /></Field>
              <Field label="Unit" htmlFor="ch-unit"><TextInput id="ch-unit" list="feed-units" name="unit" maxLength={20} defaultValue={changing.unit ?? ""} /></Field>
            </div>
            <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="soaked" defaultChecked={changing.soaked} className="h-5 w-5" />Soaked</label>
          </>
        )}
      </FormDialog>
      <FormDialog open={adding !== null} onClose={() => setAdding(null)} title="Add feed" action={addFeedItemAction} submitLabel="Add to plan" onDone={(r) => { setNote(r); setAdding(null); }}>
        {adding !== null && (
          <>
            <Field label="Horse" htmlFor="fd-horse"><Select id="fd-horse" name="horse" defaultValue={adding === "any" ? need(horses[0], "horses[0]").id : adding}><HorseOptions horses={horses} /></Select></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Feeding" htmlFor="fd-time"><Select id="fd-time" name="time" defaultValue="morning">{TIMES.map((t) => <option key={t} value={t}>{TIME_LABEL[t]}</option>)}</Select></Field>
              <Field label="Kind" htmlFor="fd-kind"><Select id="fd-kind" name="kind" defaultValue="hay">{FEED_KINDS.map((k) => <option key={k} value={k}>{(k[0] ?? "").toUpperCase() + k.slice(1)}</option>)}</Select></Field>
            </div>
            <Field label="What" htmlFor="fd-product"><TextInput id="fd-product" name="product" required maxLength={120} placeholder="For example: Coastal hay" /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Amount" htmlFor="fd-amount"><TextInput id="fd-amount" name="amount" type="number" inputMode="decimal" min={0} step="any" /></Field>
              <Field label="Unit" htmlFor="fd-unit"><TextInput id="fd-unit" list="feed-units" name="unit" maxLength={20} placeholder="lb, flakes, scoops" /></Field>
            </div>
            <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="soaked" className="h-5 w-5" />Soaked</label>
          </>
        )}
      </FormDialog>
    </div>
  );
}
