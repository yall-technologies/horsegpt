"use client";
import Link from "next/link";
import { Button } from "@core/ui/button";
import type { TrackMode } from "../../domain/tracker-state";
import { HorsePick, type Horse } from "./horse-pick";

/** Pick the horse, then one big button. */
export function BeforeStart({ mode, horses, picked, onPick, onStart, checkin, saver }: {
  mode: TrackMode; horses: Horse[]; picked: string[]; onPick: (ids: string[]) => void; onStart: () => void; checkin: boolean; saver: boolean;
}) {
  const day = mode === "day";
  return (
    <>
      {horses.length > 0 && (
        <HorsePick horses={horses} picked={picked} onChange={(ids) => onPick(day ? ids.slice(-1) : ids)} legend={day ? "Is this phone on a horse? Pick it, or leave it for you" : "Who are you riding?"} />
      )}
      <Button variant="primary" className="min-h-20 w-full text-[22px] md:min-h-20" onClick={onStart}>{day ? "Start my day" : "Start ride"}</Button>
      <div className="grid gap-2 text-[15px] text-muted max-[300px]:hidden">
        {day && <p>Leave it running all day. When you finish you cut it into rides, and nothing is counted until you do.</p>}
        <p>Your phone keeps the ride even if the signal drops. Keep HorseGPT open on the screen: a phone stops GPS for a closed page.</p>
        {saver && <p>Battery saver is on, so points are further apart. <Link href="/ride/settings">Change it</Link></p>}
        {!checkin && <p>Riding alone? <Link href="/ride/safety">Start a safety check-in</Link> first, so people you pick can see where you are and get a fall alert.</p>}
        <p><Link href="/ride/log">Log a ride by hand instead</Link></p>
      </div>
    </>
  );
}
