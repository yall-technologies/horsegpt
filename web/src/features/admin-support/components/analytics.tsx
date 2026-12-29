"use client";
import { useEffect } from "react";
import posthog from "posthog-js";
import { analyticsAllowed, onAnalyticsChoice } from "@core/privacy/analytics-choice";
import { scrubEventProps } from "../domain/analytics-core";
import { forgetAnalytics } from "../domain/forget-analytics";

let started = false;
let stopped = false;

function start(key: string) {
  if (started && !stopped) return;
  if (!started) {
    started = true;
    posthog.init(key, {
      api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com",
      capture_pageview: "history_change",
      capture_pageleave: true,
      person_profiles: "identified_only",
      respect_dnt: true,
      opt_out_persistence_by_default: true, // said no: no cookie and no storage either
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
  } else {
    posthog.__loaded = true;
    posthog.reset(true); // a new start: not tied to what was counted before they said no
  }
  stopped = false;
  // PostHog keeps its own note of an earlier no. The person has since said yes, so clear it.
  if (posthog.has_opted_out_capturing()) posthog.opt_in_capturing({ captureEventName: false });
}

function stop() {
  if (started && !stopped) {
    stopped = true;
    posthog.opt_out_capturing();
    // PostHog holds events for about 3 seconds and tries failed ones again, and opting out doesn't empty those lists.
    // While this is false it drops them instead of sending, and our own track() stays quiet too.
    posthog.__loaded = false;
  }
  forgetAnalytics();
}

// PostHog product analytics. Off when NEXT_PUBLIC_POSTHOG_KEY isn't set (local and tests).
// Runs until the person says no, in the cookie notice or in Settings, and then stops at once, in every open tab.
// No session recording, no surveys; inputs are never captured; invite and reset codes are scrubbed from URLs.
export function Analytics() {
  useEffect(() => {
    const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
    if (!key) return;
    const follow = () => (analyticsAllowed() ? start(key) : stop());
    follow();
    return onAnalyticsChoice(follow);
  }, []);
  return null;
}
