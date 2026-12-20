"use client";
import { useEffect } from "react";
import posthog from "posthog-js";
import { cleanEventProps, isTrackedEvent, parseTrackProps, type DirectoryEvent } from "../domain/analytics-events";

// Sends one product event. Does nothing when analytics is off (no key, cookie notice declined, tests).
const BARE_1500 = 1500;
export function track(event: DirectoryEvent, props?: Record<string, unknown>) {
  if (!posthog.__loaded) return;
  posthog.capture(event, cleanEventProps(props));
}

// Sends an event once when a page shows (search results, a listing, a finished claim).
export function TrackOnView({ event, props }: { event: DirectoryEvent; props?: Record<string, unknown> }) {
  const key = JSON.stringify(props ?? {});
  useEffect(() => {
    // PostHog starts in the layout's effect; give it a moment on the very first page.
    const t = setTimeout(() => track(event, JSON.parse(key)), posthog.__loaded ? 0 : BARE_1500);
    return () => clearTimeout(t);
  }, [event, key]);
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
