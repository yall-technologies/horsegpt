// Product analytics events (PostHog). Pure helpers so they can be unit-tested.
// Business directory measures (directory spec 3.8, Dec 16 2026): searches, listing views, Call/Text/Email/Directions/Website taps,
// claims started and finished, rider links, removal-request link taps.
// Never send what a member typed (search words, names, phone numbers): only filters, counts and public listing ids.

import { MEMBER_EVENTS } from "./member-events.ts";

const BARE_80 = 80;
export const DIRECTORY_EVENTS = [
  "directory_search",          // /businesses list or map, or Find a pro, loaded with results
  "directory_listing_view",    // a business page opened
  "directory_contact_tap",     // Call, Text, Email, Directions or Website on a business page
  "directory_claim_started",   // "Claim this business" pressed
  "directory_claim_finished",  // claim approved at once (phone matched) or sent to staff
  "directory_rider_link",      // "Link me" (rides for / trains with / boards at) sent
  "directory_removal_request", // the remove-my-info link on a business page
] as const;
export const TRACKED_EVENTS = [...DIRECTORY_EVENTS, ...MEMBER_EVENTS] as const;
export type TrackedEvent = (typeof TRACKED_EVENTS)[number];

export const isTrackedEvent = (name: unknown): name is TrackedEvent =>
  typeof name === "string" && (TRACKED_EVENTS as readonly string[]).includes(name);

type Prop = string | number | boolean | null;

// Keeps only short plain values under known keys, so nothing a member typed can slip through.
const ALLOWED_KEYS = new Set([
  "surface", "view", "action", "outcome", "role",
  "listing_id", "kind", "type", "state", "discipline", "breed", "service", "group", "sort",
  "open_only", "near_me", "radius_mi", "has_query", "results", "page", "days_since_first",
]);
export function cleanEventProps(raw: Record<string, unknown> | null | undefined): Record<string, Prop> {
  const out: Record<string, Prop> = {};
  if (!raw) return out;
  for (const [k, v] of Object.entries(raw)) {
    if (!ALLOWED_KEYS.has(k)) continue;
    if (typeof v === "boolean" || v === null) out[k] = v;
    else if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
    else if (typeof v === "string") out[k] = v.slice(0, BARE_80);
  }
  return out;
}

// Reads a data-track-props attribute (JSON). Bad JSON means no props, never an error.
export function parseTrackProps(attr: string | null | undefined): Record<string, Prop> {
  if (!attr) return {};
  try { const v = JSON.parse(attr); return v && typeof v === "object" && !Array.isArray(v) ? cleanEventProps(v) : {}; } catch { return {}; }
}

// data-* attributes for an element whose tap (or, on a form, whose submit) sends an event.
export function trackAttrs(event: TrackedEvent, props?: Record<string, unknown>): { "data-track": TrackedEvent; "data-track-props"?: string } {
  const p = cleanEventProps(props);
  return Object.keys(p).length ? { "data-track": event, "data-track-props": JSON.stringify(p) } : { "data-track": event };
}
