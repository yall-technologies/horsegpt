"use client";
import Link from "next/link";
import { useState } from "react";
import { Button, buttonClass } from "@core/ui/button";
import { Icon } from "@core/ui/icons";
import { covers } from "../domain/days";
import { metersApart } from "../domain/distance";

type Props = { event: { id: string; slug: string; name: string; starts_on: string; ends_on: string | null; lat: number | null; lng: number | null }; meters: number; entered: boolean; today: string };
const WAIT_MS = 10_000, FRESH_MS = 60_000;

/** On show day: "Are you here?" checks the phone's place once, only when tapped, and brings up what you need at the grounds. Nothing is stored or sent. */
export function HereNow({ event: e, meters, entered, today }: Props) {
  const [state, setState] = useState<"ask" | "busy" | "here" | "away" | "off">("ask");
  if (!covers(e, today)) return null;
  const check = () => {
    if (e.lat == null || e.lng == null || !("geolocation" in navigator)) { setState("here"); return; }
    const arena = { lat: e.lat, lng: e.lng };
    setState("busy");
    navigator.geolocation.getCurrentPosition(
      (p) => setState(metersApart({ lat: p.coords.latitude, lng: p.coords.longitude }, arena) <= meters + p.coords.accuracy ? "here" : "away"),
      () => setState("off"), { timeout: WAIT_MS, maximumAge: FRESH_MS });
  };
  return (
    <div role="status" className="grid gap-3 rounded-[16px] border border-gold-line bg-gold-soft p-4">
      <p className="font-semibold">{state === "here" ? `You're at ${e.name}.` : state === "away" ? "You don't look to be at the grounds yet." : `${e.name} is today. Are you there?`}</p>
      {state === "off" && <p className="text-[15px]">Your phone didn&apos;t share its place. Everything below still works.</p>}
      <div className="flex flex-wrap gap-2">
        {(state === "ask" || state === "busy" || state === "away") && <Button size="sm" icon="pin" disabled={state === "busy"} onClick={check}>{state === "busy" ? "Checking…" : state === "away" ? "Check again" : "I'm here"}</Button>}
        {entered && <Link href={`/events/${e.slug}/gate`} className={buttonClass("secondary", "sm")}><Icon name="qr" />Gate pass</Link>}
        <a href="#live" className={buttonClass("secondary", "sm")}><Icon name="flag" />Draw and live board</a>
        <Link href={`/feed/new?event=${e.id}`} className={buttonClass("secondary", "sm")}><Icon name="camera" />Post from the show</Link>
      </div>
    </div>
  );
}
