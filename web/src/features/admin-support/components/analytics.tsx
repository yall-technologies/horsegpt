"use client";
import { useEffect } from "react";
import posthog from "posthog-js";
import { scrubEventProps } from "../domain/analytics-core";

// PostHog product analytics. Off when NEXT_PUBLIC_POSTHOG_KEY isn't set (local and tests).
// No session recording, no surveys; inputs are never captured; invite and reset codes are scrubbed from URLs.
export function Analytics() {
  useEffect(() => {
    const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
    if (!key || posthog.__loaded) return;
    // A declined cookie notice keeps analytics off.
    try { if (localStorage.getItem("hg-cookie-notice-ok") === "0") return; } catch { /* ignore */ }
    posthog.init(key, {
      api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com",
      capture_pageview: "history_change",
      capture_pageleave: true,
      person_profiles: "identified_only",
      respect_dnt: true,
      disable_session_recording: true,
      disable_surveys: true,
      advanced_disable_flags: true, // no feature flags are used, and that call repeats the page address uncleaned
      mask_all_text: true,
      mask_all_element_attributes: true,
      before_send: (event) => {
        if (!event) return event;
        event.properties = scrubEventProps(event.properties ?? {});
        if (event.$set) event.$set = scrubEventProps(event.$set);
        if (event.$set_once) event.$set_once = scrubEventProps(event.$set_once);
        return event;
      },
    });
  }, []);
  return null;
}
