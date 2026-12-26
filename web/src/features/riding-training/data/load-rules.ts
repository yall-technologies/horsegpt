import "server-only";
import { cache } from "react";
import { liveNumbers, liveText } from "@core/policy/live";
import { readLiveFlag } from "@core/policy/live-flag";
import { isVisibility, RULE_KEYS, SWITCH_KEYS, type RideNumbers, type RideRules, type RideSwitches } from "../domain/ride-rules";

/** Admin's riding settings and switches. A missing setting stops the page (no silent default); a missing switch is off. */
export const loadRideRules = cache(async (): Promise<RideRules> => {
  const names = Object.entries(RULE_KEYS) as [keyof RideNumbers, (typeof RULE_KEYS)[keyof RideNumbers]][];
  const flags = Object.entries(SWITCH_KEYS) as [keyof RideSwitches, (typeof SWITCH_KEYS)[keyof RideSwitches]][];
  const [live, visibility, on] = await Promise.all([
    liveNumbers(names.map(([, key]) => key)),
    liveText("ride_default_visibility"),
    Promise.all(flags.map(async ([name, key]) => [name, await readLiveFlag(key)] as const)),
  ]);
  return {
    ...(Object.fromEntries(names.map(([name, key]) => [name, live[key]])) as RideNumbers),
    on: Object.fromEntries(on) as RideSwitches,
    visibility: isVisibility(visibility) ? visibility : "members",
  };
});

/** One switch, for an action that must not run while its part is off. */
export const rideSwitchOn = (name: keyof RideSwitches) => readLiveFlag(SWITCH_KEYS[name]);
