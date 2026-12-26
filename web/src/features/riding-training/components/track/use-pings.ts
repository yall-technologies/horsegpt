"use client";
import { useEffect, useRef, type RefObject } from "react";
import { MS_PER_SECOND } from "@core/config/units";
import { liveLinkPingAction } from "../../actions/live-link-ping";
import { safetyPingAction } from "../../actions/safety-ping";
import type { Fix } from "../../domain/tracker-state";

const FIRST_PING_MS = 3000;
type Battery = { level: number };

async function batteryPercent(): Promise<number | null> {
  const ask = (navigator as Navigator & { getBattery?: () => Promise<Battery> }).getBattery;
  try { return ask ? Math.round((await ask.call(navigator)).level * 100) : null; } catch { return null; }
}

/** Sends where the rider is to the people on their check-in and their live link, as often as Admin set. onLinkEnded: the link ran out or was stopped elsewhere. */
export function usePings(last: RefObject<Fix | null>, on: { checkin: boolean; live: boolean }, seconds: number, onLinkEnded: () => void) {
  const { checkin, live } = on;
  const ended = useRef(onLinkEnded);
  useEffect(() => { ended.current = onLinkEnded; }, [onLinkEnded]);
  useEffect(() => {
    if (!checkin && !live) return;
    const send = async () => {
      const p = last.current;
      if (!p) return;
      // Weak signal: the next one tries again.
      if (checkin) void safetyPingAction(p.lat, p.lng).catch(() => {});
      if (live) void liveLinkPingAction(p.lat, p.lng, await batteryPercent()).then((r) => { if (r.over) ended.current(); }).catch(() => {});
    };
    const first = setTimeout(send, FIRST_PING_MS);
    const t = setInterval(send, seconds * MS_PER_SECOND);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [last, checkin, live, seconds]);
}
