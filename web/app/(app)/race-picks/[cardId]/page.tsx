import { SureButton } from "@core/ui/confirm-button";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NoBets } from "@/components/racing/no-bets";
import { AddEntryForm, ResultsForm } from "@/components/racing/owner-tools";
import { PickForm } from "@/components/racing/pick-form";
import { Badge } from "@core/ui/badge";
import { Button } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { longDate } from "@/lib/care-dates";
import { getCard, type FormLine, type PickRow, type RaceEntry } from "@/lib/data/racing";
import { oddsValue, scorePick } from "@/lib/race-picks";
import { getMe } from "@core/supabase/server";
import { deleteCardAction, deleteEntryAction, deletePickAction, scratchAction } from "../actions";

export const metadata: Metadata = { title: "Race" };

const SURFACE: Record<string, string> = { dirt: "Dirt", turf: "Turf", synthetic: "Synthetic", other: "Other surface" };
const ord = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th"}`;

// One race: the horses with their past results (handicapping helper), your pick, everyone's picks, and results.
export default async function Race({ params, searchParams }: { params: Promise<{ cardId: string }>; searchParams: Promise<{ added?: string }> }) {
  const { cardId } = await params;
  const sp = await searchParams;
  const me = await getMe();
  const r = await getCard(cardId, Boolean(me?.isAdmin));
  if (r.state === "none") notFound();
  if (r.state !== "ok" || !r.view) {
    return (
      <>
        <p className="mb-2"><Link href="/race-picks" className="underline">Back to race picks</Link></p>
        {r.state === "missing"
          ? <EmptyState icon="flag" title="Race picks aren't switched on yet" body="Nothing was lost. Try again later." />
          : <ErrorState title="This race didn't load." body="It may be a weak signal. Reload the page to try again." />}
      </>
    );
  }
  const { card, entries, picks, form, mine, canEdit } = r.view;
  const label = (e: RaceEntry) => `${e.program_no} ${e.horse_name}`;
  const byId = new Map(entries.map((e) => [e.id, e]));
  const name = (id: string | null) => (id && byId.get(id) ? label(byId.get(id)!) : null);
  const finish = Object.fromEntries(entries.filter((e) => e.finish_pos).map((e) => [e.id, e.finish_pos!]));
  const formBy = new Map<string, FormLine[]>();
  for (const f of form) formBy.set(f.entry_id, [...(formBy.get(f.entry_id) ?? []), f]);
  const fav = entries.filter((e) => !e.scratched && oddsValue(e.morning_line) !== null).sort((a, b) => oddsValue(a.morning_line)! - oddsValue(b.morning_line)!)[0];
  const open = card.status === "open";
  const runners = entries.filter((e) => !e.scratched);

  return (
    <>
      <p className="mb-2"><Link href="/race-picks" className="underline">Back to race picks</Link></p>
      <PageHeader title={`${card.track}, race ${card.race_no}`}
        sub={<>{longDate(card.race_date)} · {[card.distance, SURFACE[card.surface], card.race_type].filter(Boolean).join(" · ")} · {entries.length} {entries.length === 1 ? "horse" : "horses"}</>}
        action={<Badge tone={open ? "teal" : card.status === "official" ? "ok" : "neutral"}>{open ? "Picks open" : card.status === "official" ? "Results in" : "Picks closed"}</Badge>} />
      <NoBets />
      {sp.added && <p role="status" className="mt-3 rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-3 py-2">Race saved. Post your pick below.</p>}

      <section aria-labelledby="field-h" className="mt-6 grid gap-3">
        <h2 id="field-h" className="text-[19px]">The field</h2>
        {entries.length === 0 ? <EmptyState title="No horses yet" body={canEdit ? "Add the horses below." : "The member who added this race hasn't added horses yet."} /> : (
          <ul className="grid gap-2">
            {entries.map((e) => {
              const past = formBy.get(e.id) ?? [];
              return (
                <li key={e.id} className={`rounded-[14px] border border-line bg-card p-3.5`}>
                  <div className="flex flex-wrap items-start gap-3">
                    <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-[10px] border border-line bg-side font-bold">{e.program_no}</span>
                    <div className="min-w-0 flex-1">
                      <p className="font-bold long-text">
                        <span className="sr-only">Program {e.program_no}: </span><span className={e.scratched ? "line-through" : undefined}>{e.horse_name}</span>
                        {e.scratched && <span className="ml-2"><Badge>Scratched</Badge></span>}
                        {e.finish_pos && <span className="ml-2"><Badge tone="ok">Finished {ord(e.finish_pos)}</Badge></span>}
                        {fav?.id === e.id && !e.finish_pos && <span className="ml-2"><Badge tone="sample">Morning-line favorite</Badge></span>}
                      </p>
                      <p className="text-[15px] text-muted long-text">{[e.jockey && `Jockey: ${e.jockey}`, e.trainer && `Trainer: ${e.trainer}`].filter(Boolean).join(" · ") || "No jockey or trainer listed"}</p>
                    </div>
                    <span className="text-right"><span className="block text-[13px] text-muted">Morning line</span><span className="font-bold">{e.morning_line ?? "–"}</span></span>
                  </div>
                  {past.length === 0 ? <p className="mt-1 text-[14px] text-muted">No past results on HorseGPT yet.</p> : (
                    <details className="mt-2">
                      <summary className="min-h-11 cursor-pointer py-2 font-semibold text-teal-dark">Past results on HorseGPT ({past.length})</summary>
                      <ul className="grid gap-1 pb-1 text-[15px]">
                        {past.map((p, i) => (
                          <li key={i} className="long-text">{p.place ? `${ord(p.place)}` : "Ran"} · {p.event_name}{p.class_name ? `, ${p.class_name}` : ""}{p.event_date ? ` · ${longDate(p.event_date)}` : ""}{p.time_text ? ` · ${p.time_text}` : ""}</li>
                        ))}
                      </ul>
                    </details>
                  )}
                  {canEdit && open && (
                    <div className="mt-1 flex flex-wrap gap-2">
                      <form action={scratchAction}><input type="hidden" name="entry" value={e.id} /><input type="hidden" name="card" value={card.id} /><input type="hidden" name="on" value={e.scratched ? "0" : "1"} />
                        <Button type="submit" size="sm" variant="ghost">{e.scratched ? "Put back in" : "Scratch"}<span className="sr-only"> {e.horse_name}</span></Button></form>
                      <form action={deleteEntryAction}><input type="hidden" name="entry" value={e.id} /><input type="hidden" name="card" value={card.id} />
                        <SureButton type="submit" size="sm" variant="ghost" icon="trash">Remove<span className="sr-only"> {e.horse_name}</span></SureButton></form>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="pick-h" className="mt-8 grid gap-3">
        <h2 id="pick-h" className="text-[19px]">Your pick</h2>
        {open ? (
          runners.length < 2 ? <p className="text-muted">Picks open once the race has at least two horses.</p> : (
            <Card>
              <PickForm cardId={card.id} options={runners.map((e) => ({ id: e.id, label: label(e) }))} mine={mine} />
              {mine && <form action={deletePickAction} className="mt-3"><input type="hidden" name="card" value={card.id} /><SureButton again="Tap again to take it back" type="submit" size="sm" variant="ghost" icon="trash">Take back my pick</SureButton></form>}
            </Card>
          )
        ) : mine ? <PickLine p={mine} name={name} finish={finish} official={card.status === "official"} /> : <p className="text-muted">Picks are closed for this race.</p>}
      </section>

      <section aria-labelledby="picks-h" className="mt-8 grid gap-3">
        <h2 id="picks-h" className="text-[19px]">Members&rsquo; picks ({picks.length})</h2>
        {picks.length === 0 ? <p className="text-muted">No picks yet. Be the first.</p> : (
          <ul className="grid gap-2">{picks.map((p) => <li key={p.id}><PickLine p={p} name={name} finish={finish} official={card.status === "official"} /></li>)}</ul>
        )}
      </section>

      {canEdit && (
        <section aria-labelledby="owner-h" className="mt-8 grid gap-4">
          <h2 id="owner-h" className="text-[19px]">Run this race</h2>
          {open && <Card><h3 className="mb-3 text-[17px]">Add a horse</h3><AddEntryForm cardId={card.id} /></Card>}
          {runners.length > 0 && <Card><h3 className="mb-3 text-[17px]">{card.status === "official" ? "Fix the results" : "Enter results"}</h3>
            <ResultsForm cardId={card.id} entries={entries.map((e) => ({ id: e.id, label: label(e), finish: e.finish_pos, scratched: e.scratched }))} /></Card>}
          <form action={deleteCardAction}><input type="hidden" name="card" value={card.id} /><SureButton again="Tap again to delete" type="submit" variant="danger" icon="trash">Delete this race</SureButton></form>
        </section>
      )}
    </>
  );
}

function PickLine({ p, name, finish, official }: { p: PickRow; name: (id: string | null) => string | null; finish: Record<string, number>; official: boolean }) {
  const s = scorePick({ win: p.win_entry, place: p.place_entry, show: p.show_entry, exactaFirst: p.exacta_first, exactaSecond: p.exacta_second }, finish);
  const parts: [string, string | null, boolean][] = [
    ["Win", name(p.win_entry), s.hits.win], ["Place", name(p.place_entry), s.hits.place], ["Show", name(p.show_entry), s.hits.show],
    ["Exacta", p.exacta_first ? `${name(p.exacta_first)} then ${name(p.exacta_second)}` : null, s.hits.exacta],
  ];
  return (
    <div className={`rounded-[14px] border p-3.5 ${p.is_me ? "border-teal bg-teal-soft" : "border-line bg-card"}`}>
      <p className="flex flex-wrap items-center gap-2 font-semibold">{p.who ?? "Member"}{p.is_me && <Badge tone="teal">You</Badge>}
        {official && <Badge tone={s.points ? "ok" : "neutral"}>{s.points} points</Badge>}</p>
      <ul className="mt-1 grid gap-0.5 text-[15px]">
        {parts.filter(([, v]) => v).map(([k, v, hit]) => <li key={k} className="long-text"><span className="text-muted">{k}:</span> {v}{official && hit ? " ✓" : ""}{official && hit && <span className="sr-only"> (hit)</span>}</li>)}
      </ul>
      {p.note && <p className="mt-1 text-[15px] long-text">&ldquo;{p.note}&rdquo;</p>}
    </div>
  );
}
