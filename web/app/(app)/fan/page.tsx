import Link from "next/link";
import { eventLabel } from "@/lib/event-status";
import type { Metadata } from "next";
import { classBoard, fanClasses, fanEvents, fantasyField, leaderboard, myPicks, type FanEvent } from "@/lib/data/fan";
import { liveNumbers } from "@core/policy/live";
import { scoreVsJudges } from "@/lib/groups-core";
import { isUuid, ordinal } from "@/lib/social-core";
import { Badge, Card, EmptyState, Icon, PageHeader, Tabs, cx } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { PickButton, ScoreForm } from "@/components/fan/forms";

import { need } from "@core/data/need";
export const metadata: Metadata = { title: "Fan games" };

// Fan judging and fantasy: points only, no money and no prizes. Points come from real, official results.
export default async function FanPage({ searchParams }: { searchParams: Promise<{ event?: string; tab?: string; class?: string }> }) {
  const sp = await searchParams;
  const events = await fanEvents();
  const ev = isUuid(sp.event) ? events.rows.find((e) => e.id === sp.event) : undefined;
  if (!ev) {
    return (
      <div className="mx-auto grid max-w-[760px] gap-1">
        <PageHeader title="Fan games" sub="Pick a fantasy stable for a show, or score runs along with the judges. Points only: no money, no prizes." />
        {sp.event && <p role="alert" className="error-box mb-3">That event isn&rsquo;t here. Pick one below.</p>}
        {events.state === "missing" ? <EmptyState icon="ribbon" title="Fan games aren't switched on yet" body="Nothing was lost. Try again later." />
          : events.state === "error" ? <LoadFailed what="events" href="/fan" />
          : events.rows.length === 0 ? (
            <EmptyState icon="ribbon" title="No events to play yet" body="Fan games open for shows on HorseGPT from a month back to three months ahead."
              action={{ label: "See events", href: "/events" }} />
          ) : (
            <ul className="grid gap-2" aria-label="Events">
              {events.rows.map((e) => (
                <li key={e.id}>
                  <Link href={`/fan?event=${e.id}`} className="flex min-h-16 items-center gap-3 rounded-[16px] border border-line bg-card p-3 text-ink no-underline hover:bg-soft md:p-4">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] border border-line bg-side text-gold-ink"><Icon name="ribbon" size={22} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{e.name}</span>
                      <span className="block truncate text-[14.5px] text-muted">{[dateText(e), [e.city, e.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</span>
                    </span>
                    {(() => { const l = eventLabel({ startsOn: e.starts_on, endsOn: e.ends_on, resultsCount: e.results_in }); return e.picks_open ? <Badge tone="teal">Picks open</Badge> : l.resultsIn ? <Badge tone="gold">Results in</Badge> : l.phase === "live" ? <Badge tone="teal">Live now</Badge> : null; })()}
                    {e.my_picks > 0 && <Badge>{e.my_picks} picked</Badge>}
                  </Link>
                </li>
              ))}
            </ul>
          )}
      </div>
    );
  }
  const tab = sp.tab === "board" ? "board" : sp.tab === "judge" ? "judge" : "fantasy";
  const base = `/fan?event=${ev.id}`;
  return (
    <div className="mx-auto grid max-w-[760px] gap-1">
      <Link href="/fan" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />All events</Link>
      <PageHeader title={ev.name} sub={[dateText(ev), [ev.city, ev.state].filter(Boolean).join(", "), "Points only"].filter(Boolean).join(" · ")} />
      <Tabs label="Fan games" current={tab} items={[
        { key: "fantasy", label: "My stable", href: base },
        { key: "board", label: "Leaderboard", href: `${base}&tab=board` },
        { key: "judge", label: "Judge along", href: `${base}&tab=judge` },
      ]} />
      {tab === "fantasy" ? <Fantasy ev={ev} /> : tab === "board" ? <Board ev={ev} /> : <Judge ev={ev} cls={isUuid(sp.class) ? sp.class : null} base={base} />}
    </div>
  );
}

function dateText(e: FanEvent) {
  const f = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return e.ends_on && e.ends_on !== e.starts_on ? `${f(e.starts_on)} to ${f(e.ends_on)}` : f(e.starts_on);
}

async function Fantasy({ ev }: { ev: FanEvent }) {
  const [field, picks, { fantasy_picks_max: most }] = await Promise.all([fantasyField(ev.id), myPicks(ev.id), liveNumbers(["fantasy_picks_max"])]);
  const total = picks.rows.reduce((s, p) => s + p.points, 0);
  const full = picks.rows.length >= most;
  return (
    <div className="grid gap-5">
      <Card tone="cream" className="grid gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[18px]">My stable ({picks.rows.length} of {most})</h2>
          <p className="font-semibold">{total} {total === 1 ? "point" : "points"}</p>
        </div>
        <p className="text-[15px] text-muted">
          {ev.picks_open ? `Pick up to ${most} horse-and-rider pairs before the show starts.` : "Picks are closed."}{" "}
          1st place is 10 points, 2nd is 9, down to 10th at 1. Points come from official results.
        </p>
        {picks.state === "error" ? <LoadFailed what="your picks" href={`/fan?event=${ev.id}`} />
          : picks.rows.length === 0 ? <p className="text-muted">No picks yet.</p> : (
            <ul className="grid gap-2">
              {picks.rows.map((p) => (
                <li key={p.pick_key} className="flex items-center gap-3 rounded-[12px] border border-line bg-card p-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{p.horse_name}</p>
                    <p className="truncate text-[14.5px] text-muted">{[p.rider_name, p.runs ? `${p.runs} official ${p.runs === 1 ? "run" : "runs"}` : "No results yet"].filter(Boolean).join(" · ")}</p>
                  </div>
                  <p className="shrink-0 font-semibold">{p.points} pts</p>
                  {ev.picks_open && <PickButton event={ev.id} horse={p.horse_name} rider={p.rider_name} picked />}
                </li>
              ))}
            </ul>
          )}
      </Card>
      <section aria-labelledby="field-h" className="grid gap-2">
        <h2 id="field-h" className="text-[18px]">Entered at this show</h2>
        {field.state === "error" ? <LoadFailed what="the entries" href={`/fan?event=${ev.id}`} />
          : field.rows.length === 0 ? <EmptyState icon="horse" title="No entries shown yet" body="When the show office posts entries on HorseGPT, you can pick from them here." />
          : (
            <ul className="grid gap-2">
              {field.rows.map((f) => (
                <li key={f.pick_key} className={cx("flex items-center gap-3 rounded-[12px] border bg-card p-3", f.picked ? "border-teal" : "border-line")}>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{f.horse_name}</p>
                    <p className="truncate text-[14.5px] text-muted">{[f.rider_name, f.classes].filter(Boolean).join(" · ")}</p>
                  </div>
                  {ev.picks_open ? <PickButton event={ev.id} horse={f.horse_name} rider={f.rider_name} picked={f.picked} disabled={!f.picked && full} />
                    : f.picked ? <Badge tone="teal">Picked</Badge> : null}
                </li>
              ))}
            </ul>
          )}
      </section>
    </div>
  );
}

async function Board({ ev }: { ev: FanEvent }) {
  const b = await leaderboard(ev.id);
  if (b.state === "error") return <LoadFailed what="the leaderboard" href={`/fan?event=${ev.id}&tab=board`} />;
  if (b.rows.length === 0) return <EmptyState icon="ribbon" title="No players yet" body="Be the first: pick your stable." action={{ label: "Pick my stable", href: `/fan?event=${ev.id}` }} />;
  return (
    <div className="grid gap-2">
      {ev.results_in === 0 && <p className="notice">No official results yet. Points start when the show office posts them.</p>}
      <ol className="grid gap-2" aria-label="Leaderboard">
        {b.rows.map((r, i) => (
          <li key={i} className={cx("flex items-center gap-3 rounded-[12px] border bg-card p-3", r.is_me ? "border-teal bg-teal-soft" : "border-line")}>
            <span className="w-12 shrink-0 text-center text-[17px] font-bold">{ordinal(r.place)}</span>
            <span className="min-w-0 flex-1 truncate font-semibold">{r.display_name}{r.is_me && <span className="font-normal text-muted"> (you)</span>}</span>
            <span className="shrink-0 font-semibold">{r.points} pts</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

async function Judge({ ev, cls, base }: { ev: FanEvent; cls: string | null; base: string }) {
  const classes = await fanClasses(ev.id);
  if (classes.state === "error") return <LoadFailed what="the classes" href={`${base}&tab=judge`} />;
  if (classes.rows.length === 0) return <EmptyState icon="ribbon" title="No classes shown yet" body="When the show office posts runs, you can score them here." />;
  const pick = classes.rows.find((c) => c.class_id === cls) ?? need(classes.rows[0], "class");
  const runs = await classBoard(pick.class_id);
  return (
    <div className="grid gap-4">
      <p className="text-[15px] text-muted">Score each run the way you see it. When the official score posts, you&rsquo;ll see how close you were. Fan averages show once 3 fans have scored.</p>
      {classes.rows.length > 1 && (
        <nav aria-label="Classes" className="flex flex-wrap gap-2">
          {classes.rows.map((c) => (
            <Link key={c.class_id} href={`${base}&tab=judge&class=${c.class_id}`} aria-current={c.class_id === pick.class_id ? "page" : undefined}
              className={cx("inline-flex min-h-12 items-center rounded-full border-[1.5px] px-4 font-semibold no-underline",
                c.class_id === pick.class_id ? "border-ink bg-soft text-ink" : "border-line text-ink hover:bg-soft")}>
              {c.name}
            </Link>
          ))}
        </nav>
      )}
      <h2 className="text-[18px]">{pick.name}</h2>
      {runs.state === "error" ? <LoadFailed what="the runs" href={`${base}&tab=judge&class=${pick.class_id}`} />
        : runs.rows.length === 0 ? <EmptyState icon="horse" title="No runs yet" body="Runs show here as the show office posts them." />
        : (
          <ul className="grid gap-3">
            {runs.rows.map((r) => {
              const vs = scoreVsJudges(r.my_score, r.official_score);
              const horse = r.horse_name ?? "this run";
              return (
                <li key={r.result_id} className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
                  <div className="flex flex-wrap items-baseline gap-2">
                    {r.run_order && <span className="text-[14px] text-muted">Run {r.run_order}</span>}
                    <p className="font-semibold">{horse}</p>
                    {r.rider_name && <p className="text-muted">{r.rider_name}</p>}
                  </div>
                  <dl className="flex flex-wrap gap-x-6 gap-y-1 text-[15px]">
                    <div><dt className="inline text-muted">Judges: </dt><dd className="inline font-semibold">{r.official ? r.official_score : "Not posted yet"}</dd></div>
                    {r.place && <div><dt className="inline text-muted">Place: </dt><dd className="inline font-semibold">{ordinal(r.place)}</dd></div>}
                    {r.fan_avg != null && <div><dt className="inline text-muted">Fans ({r.fans}): </dt><dd className="inline font-semibold">{r.fan_avg}</dd></div>}
                    {r.my_score != null && <div><dt className="inline text-muted">You: </dt><dd className="inline font-semibold">{r.my_score}</dd></div>}
                  </dl>
                  {vs && <p role="status" className="rounded-[12px] bg-side px-3 py-2 font-semibold">{vs}</p>}
                  {!(r.official && r.my_score != null) && <ScoreForm run={r.result_id} horse={horse} current={r.my_score} />}
                </li>
              );
            })}
          </ul>
        )}
    </div>
  );
}
