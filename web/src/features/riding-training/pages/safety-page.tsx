import type { Metadata } from "next";
import { SafetyActive } from "../components/safety/active";
import { SafetyLiveLink } from "../components/safety/safety-live-link";
import { YoungRiderLinks } from "../components/safety/young-rider-links";
import { SafetyStart } from "../components/safety/start";
import { myLiveLink } from "../data/live-link";
import { loadRideRules } from "../data/load-rules";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { PageHeader } from "@core/ui/page-header";
import { callName, listHorses } from "@/lib/data/care";
import { myCheckin, safetyWatching, searchWatchers, watcherChoices } from "../data/safety";
import { mapsLink } from "../domain/ride-core";
import { getTz } from "@core/config/tz";
import { SEARCH_CHARS } from "../config/limits";

export const safetyMetadata: Metadata = { title: "Safety check-in" };

const STATUS: Record<string, [string, "ok" | "danger" | "warn" | "neutral" | "teal"]> = {
  active: ["Riding now", "teal"], done: ["Back safe", "ok"], overdue: ["Not back yet", "warn"], alert: ["Needs help", "danger"], cancelled: ["Cancelled", "neutral"],
};
const timeIn = (iso: string, tz: string) => new Date(iso).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: tz });

export async function SafetyPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").slice(0, SEARCH_CHARS);
  const rules = await loadRideRules();
  const [checkin, watching, horses, known, found, live] = await Promise.all([
    myCheckin(), safetyWatching(), listHorses(), watcherChoices(), q ? searchWatchers(q) : Promise.resolve({ rows: [], failed: false }),
    rules.on.liveLink ? myLiveLink() : null,
  ]);
  const tz = await getTz();
  const time = (iso: string) => timeIn(iso, tz);
  const people = [...found.rows, ...known.rows.filter((k) => !found.rows.some((f) => f.user_id === k.user_id))];
  return (
    <>
      <PageHeader title="Safety check-in" sub={`Riding alone? Pick up to ${rules.checkinMaxPeople} people. If you don't check in on time, or you fall, they're told where you are.`} />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid content-start gap-4">
          <Card className="grid gap-4">
            {checkin ? <SafetyActive backAt={checkin.backAt} late={checkin.late} /> : (
              <>
                <h2>Start a check-in</h2>
                <form method="get" action="/ride/safety" className="flex flex-wrap items-end gap-2" role="search">
                  <div className="field min-w-0 flex-1">
                    <label htmlFor="who">Find a person by name or member number</label>
                    <input id="who" name="q" defaultValue={q} className="input min-h-12" autoComplete="off" minLength={2} maxLength={SEARCH_CHARS} />
                  </div>
                  <button type="submit" className="btn btn-secondary">Search</button>
                </form>
                {q && found.rows.length === 0 && <p role="status" className="text-muted">No members found for &ldquo;{q}&rdquo;.</p>}
                <SafetyStart people={people} horses={horses.rows.map((h) => ({ id: h.id, name: callName(h) }))}
                  maxPeople={rules.checkinMaxPeople} maxHours={rules.checkinMaxHours} usualMin={rules.checkinUsualMin} />
              </>
            )}
          </Card>
          {rules.on.liveLink && <SafetyLiveLink link={live} />}
          <Card tone="cream" className="grid gap-2">
            <h2>What your watchers get</h2>
            <ul className="list-disc pl-5 text-[15px]">
              <li>A notice in HorseGPT (and an email, unless they turned those off) if you aren&apos;t back by your time.</li>
              <li>The same right away if you tap I need help, or if the tracker senses a fall and you don&apos;t tap I&apos;m OK within {rules.helpCountdownSeconds} seconds.</li>
              <li>Your last location while the check-in is on, on their own Safety page. It&apos;s hidden again as soon as you finish.</li>
              <li>Your name and horse. Never your phone number or email.</li>
            </ul>
            <p className="text-[15px] text-muted">The fall alert works while the GPS tracker is open and your phone is with you. It can&apos;t replace calling 911.</p>
          </Card>
        </div>
        <div className="grid content-start gap-5">
        {rules.on.liveLink && <YoungRiderLinks time={time} />}
        <section aria-labelledby="watch-h" className="grid content-start gap-3">
          <h2 id="watch-h">Rides I&apos;m watching</h2>
          {watching.rows.length === 0 ? <p className="text-muted">You aren&apos;t watching over a ride right now, and none finished in the last 2 days.</p> : (
            <ul className="grid gap-2" aria-label="Rides I'm watching">
              {watching.rows.map((w) => {
                const [label, tone] = STATUS[w.status] ?? [w.status, "neutral"];
                return (
                  <li key={w.id} className="grid gap-1 rounded-[14px] border border-line bg-card p-3">
                    <p className="flex flex-wrap items-center gap-2"><span className="font-semibold">{w.rider_name}</span><Badge tone={tone}>{label}</Badge></p>
                    <p className="text-[15px] text-muted">{w.animal_name ? `On ${w.animal_name}. ` : ""}Started {time(w.started_at)}, back by {time(w.expected_back_at)}.</p>
                    {w.last_lat != null && w.last_lng != null && (
                      <p className="text-[15px]"><a href={mapsLink(w.last_lat, w.last_lng)} target="_blank" rel="noopener noreferrer">See last location in maps</a>{w.last_seen_at ? ` (${time(w.last_seen_at)})` : ""}</p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        </div>
      </div>
    </>
  );
}
