"use client";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { useBrowserValue } from "@core/ui/use-browser-value";
import { Button } from "@core/ui/button";
import type { MyLiveLink } from "../../data/live-link";
import { distWords, haversine, mapsLink, rideStats, type Units } from "../../domain/ride-core";
import type { RidePrefs } from "../../domain/ride-prefs";
import type { RideRules } from "../../domain/ride-rules";
import type { RideCommand } from "../../domain/ride-voice";
import { packTrack } from "../../domain/pack-track";
import { addFix, elapsedMs, finishAsOf, finishRide, pauseRide, resumeRide, startRide, stoppedAt, switchHorses, type Fix, type TrackMode } from "../../domain/tracker-state";
import { MS_PER_SECOND } from "@core/config/units";
import { SentNote } from "../ride/note";
import { RouteSvg } from "../ride/route-svg";
import { BeforeStart } from "./before-start";
import { CheckinNote } from "./checkin-note";
import { Controls } from "./controls";
import { FallDialog } from "./fall-dialog";
import { FollowRoute, type FollowedRoute } from "./follow-route";
import { GpsBadge } from "./gps-badge";
import type { Horse } from "./horse-pick";
import { LiveLink } from "./live-link";
import { Numbers } from "./numbers";
import { SaveDay } from "./save-day";
import { SaveRide, type SaveChoices } from "./save-ride";
import { SessionSteps, type RideSession } from "./session-steps";
import { StopAsk } from "./stop-ask";
import { StrapButton } from "./strap-button";
import { SwitchHorse } from "./switch-horse";
import { uuid } from "./store";
import { useBeats } from "./use-beats";
import { askForMotion, useFallWatch } from "./use-fall-watch";
import { useGps } from "./use-gps";
import { useHelp } from "./use-help";
import { useNow } from "./use-now";
import { usePings } from "./use-pings";
import { useSpokenUpdates } from "./use-spoken";
import { useTrackedRide } from "./use-tracked-ride";
import { useVoiceCommands } from "./use-voice-commands";
import { useWakeLock } from "./use-wake-lock";
import { VoiceButton } from "./voice-button";

const DRAWN = 1500;
/** A whole day is kept a little coarser, so it fits on the phone. */
const DAY_EVERY_MS = 3000;

type Props = {
  mode: TrackMode; horses: Horse[]; units: Units; checkin: { backAt: string } | null; live: MyLiveLink | null; rules: RideRules; prefs: RidePrefs;
  choices: SaveChoices; route: FollowedRoute | null; session: RideSession | null; warnings?: ReactNode;
};

// GPS tracker. The ride lives on the phone while riding and goes to the server only when the rider taps Save.
export function Tracker({ mode: asked, horses, units, checkin, live, rules, prefs, choices, route, session, warnings }: Props) {
  const { ride, ready, resumed, full, change, replace, current } = useTrackedRide();
  const [picked, setPicked] = useState<string[]>(() => (asked === "ride" && horses.length === 1 ? horses.map((h) => h.id) : []));
  const [link, setLink] = useState(live);
  const hasGps = useBrowserValue(() => "geolocation" in navigator, true);
  const status = ride?.status ?? "idle";
  const mode = ride?.mode ?? asked;
  const active = status === "tracking" || status === "paused";
  const now = useNow(status === "tracking");
  const saver = prefs.batterySaver ? rules.saverSeconds : 0;

  const onFix = useCallback((f: Fix) => change((r) => addFix(r, f, rules.gpsIgnoreM, r.mode === "day" ? DAY_EVERY_MS : 0), true), [change, rules.gpsIgnoreM]);
  const gps = useGps(active, saver, onFix);
  const help = useHelp(gps.last);
  const fall = useFallWatch(checkin !== null && status === "tracking", rules.stillAlertSeconds, rules.helpCountdownSeconds, help.ask);
  const strap = useBeats(change);
  useWakeLock(status === "tracking");
  usePings(gps.last, { checkin: checkin !== null && active, live: link !== null && active }, rules.pingSeconds, () => setLink(null));

  const pts = ride?.pts, breaks = ride?.breaks;
  const stats = useMemo(() => rideStats(pts ?? [], breaks ?? []), [pts, breaks]);
  const drawn = useMemo(() => packTrack(pts ?? [], [], DRAWN).pts, [pts]);
  const elapsed = ride ? elapsedMs(ride, Math.max(now, ride.resumedAt ?? 0)) : 0;
  const last = pts?.[pts.length - 1], before = pts?.[pts.length - 2];
  const between = last && before ? haversine(before, last) / Math.max(1, (last[2] - before[2]) / MS_PER_SECOND) : 0;
  const speak = prefs.spoken && status === "tracking";
  useSpokenUpdates(speak, prefs.spokenEveryM, { distanceM: stats.distanceM, elapsedMs: elapsed, avgMps: stats.avgMps }, units);
  const still = ride && rules.on.autoAsk && mode === "ride" && status === "tracking" && now > ride.quietUntil ? stoppedAt(ride, now) : null;
  const askStop = still !== null && now - still >= rules.stopAskSeconds * MS_PER_SECOND;

  const start = () => {
    help.clear();
    if (checkin) void askForMotion();
    replace(startRide({ clientRef: uuid(), mode: asked, horses: picked, now: Date.now(), routeId: route?.id, sessionKey: session?.key }));
  };
  const act: Record<RideCommand, () => void> = {
    start: () => { if (!current.current) start(); },
    pause: () => change((r) => (r.status === "tracking" ? pauseRide(r, Date.now()) : null)),
    resume: () => change((r) => (r.status === "paused" ? resumeRide(r, Date.now()) : null)),
    finish: () => change((r) => (r.status === "finished" ? null : finishRide(r, Date.now()))),
  };
  const voice = useVoiceCommands((c) => act[c]());
  const drop = () => { replace(null); help.clear(); };

  if (!ready) return <p className="text-muted">Getting the tracker ready…</p>;
  return (
    <div className="mx-auto grid max-w-xl gap-4">
      {resumed && active && <p role="status" className="notice">We picked your ride up where it left off. Your time and route are safe.</p>}
      {full && <p role="alert" className="notice">This phone is out of room, so the ride is kept only while this page stays open. Don&apos;t close it.</p>}
      {!hasGps && <p role="alert" className="notice">This browser can&apos;t use GPS. Try Chrome or Safari on your phone. Your time still runs.</p>}
      {checkin && <CheckinNote backAt={checkin.backAt} seconds={rules.pingSeconds} falls={status === "tracking"} />}
      {status === "idle" && warnings}
      {session && status === "idle" && <p className="notice">{session.label}: the steps are called out as you ride.</p>}
      {route && status === "idle" && <p className="notice">Following {route.name}. You&apos;re told if you wander off it.</p>}
      {active && askStop && still !== null && (
        <StopAsk since={still} onStill={() => change((r) => ({ ...r, quietUntil: Date.now() + rules.stopAskSeconds * MS_PER_SECOND }))} onDone={() => change((r) => finishAsOf(r, still, Date.now()))} />
      )}
      {active && session && ride?.sessionKey === session.key && <SessionSteps session={session} elapsedMs={elapsed} speak={speak} />}

      <Numbers elapsedMs={elapsed} distanceM={stats.distanceM} nowMps={status === "tracking" ? (gps.speed ?? between) : 0} avgMps={stats.avgMps} bpm={strap.bpm} units={units} />
      <p aria-live="polite" className="font-semibold empty:hidden">{status === "paused" ? "Paused. Tap Resume when you ride on." : ""}</p>
      {active && hasGps && <GpsBadge accuracy={gps.accuracy} trouble={gps.trouble} goodM={rules.gpsGoodM} poorM={rules.gpsPoorM} ignoreM={rules.gpsIgnoreM} units={units} />}

      {status === "idle" && <BeforeStart mode={asked} horses={horses} picked={picked} onPick={setPicked} onStart={start} checkin={checkin !== null} saver={saver > 0} />}
      {active && <Controls status={status === "paused" ? "paused" : "tracking"} onPause={act.pause} onResume={act.resume} onFinish={act.finish} />}
      {checkin && active && <Button variant="danger" className="min-h-16 w-full text-[19px]" onClick={() => void help.ask()}>I need help</Button>}
      {help.sent && <SentNote result={help.sent} />}
      {ride && active && mode === "ride" && horses.length > 0 && (
        <SwitchHorse horses={horses} current={ride.legs[ride.legs.length - 1]?.horses ?? []} onSwitch={(ids) => change((r) => switchHorses(r, ids, Date.now()))} />
      )}

      {active && route && ride?.routeId === route.id && <FollowRoute route={route} at={last} offM={rules.offRouteM} units={units} speak={speak} />}
      {ride && drawn.length > 0 && (
        <section aria-label="Route so far" className="grid gap-2 max-[300px]:hidden">
          <RouteSvg coords={drawn} label={`Route so far: ${distWords(stats.distanceM, units)}. Start is the ring, where you are now is the dot.`} small />
          {last && <a href={mapsLink(last[1], last[0])} target="_blank" rel="noopener noreferrer" className="justify-self-start text-[15px]">Open where I am in maps</a>}
        </section>
      )}

      {status !== "finished" && (
        <div className="flex flex-wrap items-start gap-3">
          {rules.on.voice && <VoiceButton voice={voice} />}
          {rules.on.sensors && <StrapButton strap={strap} />}
        </div>
      )}
      {active && rules.on.liveLink && <LiveLink link={link} horse={ride?.legs[ride.legs.length - 1]?.horses[0] ?? ""} onChange={setLink} riding={active} />}

      {ride && status === "finished" && (mode === "day"
        ? <SaveDay ride={ride} onSaved={drop} onDiscard={drop} />
        : <SaveRide ride={ride} stats={stats} horses={horses} units={units} choices={choices} onSaved={drop} onDiscard={drop} />)}
      {ride && status === "finished" && <Button variant="ghost" className="justify-self-start" onClick={() => change((r) => resumeRide(r, Date.now()))}>I&apos;m not done, keep tracking</Button>}
      {fall.left !== null && <FallDialog left={fall.left} onOk={fall.clear} onHelp={() => { fall.clear(); void help.ask(); }} />}
    </div>
  );
}
