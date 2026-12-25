"use client";
import { useEffect } from "react";
import posthog from "posthog-js";
import { cleanEventProps, isTrackedEvent, parseTrackProps, type TrackedEvent } from "../domain/analytics-events";

// Sends one product event. Does nothing when analytics is off (no key, cookie notice declined, tests).
export const ANALYTICS_START_MS = 1500;
export function track(event: TrackedEvent, props?: Record<string, unknown>) {
  if (!posthog.__loaded) return;
  posthog.capture(event, cleanEventProps(props));
}

// True the first time this device asks about a thing, so a page opened twice counts once.
function firstTime(once: string): boolean {
  try {
    if (localStorage.getItem(`hg-counted:${once}`)) return false;
    localStorage.setItem(`hg-counted:${once}`, "1");
  } catch { /* storage blocked: count it */ }
  return true;
}

// Sends an event when a page shows (search results, a listing). With `once`, only the first time on this device.
export function TrackOnView({ event, props, once }: { event: TrackedEvent; props?: Record<string, unknown>; once?: string }) {
  const key = JSON.stringify(props ?? {});
  useEffect(() => {
    // PostHog starts in the layout's effect; give it a moment on the very first page.
    const t = setTimeout(() => {
      if (posthog.__loaded && (!once || firstTime(once))) track(event, JSON.parse(key));
    }, posthog.__loaded ? 0 : ANALYTICS_START_MS);
    return () => clearTimeout(t);
  }, [event, key, once]);
  return null;
}

// One listener for the whole app: a tap on [data-track], or the submit of form[data-track], sends that event.
export function TrackClicks() {
  useEffect(() => {
    const send = (el: Element | null) => {
      const name = el?.getAttribute("data-track");
      if (el && isTrackedEvent(name)) track(name, parseTrackProps(el.getAttribute("data-track-props")));
    };
    const onClick = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest?.("[data-track]");
      if (el && el.tagName !== "FORM") send(el);
    };
    const onSubmit = (e: SubmitEvent) => {
      const f = e.target as Element | null;
      if (f?.tagName === "FORM" && f.hasAttribute("data-track")) send(f);
    };
    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit, true);
    return () => { document.removeEventListener("click", onClick, true); document.removeEventListener("submit", onSubmit, true); };
  }, []);
  return null;
}
