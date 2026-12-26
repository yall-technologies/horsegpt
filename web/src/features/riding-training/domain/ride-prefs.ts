import type { Visibility } from "./ride-rules";

/** How one member likes the riding app. No row saved yet: Admin's starting choices. */
export type RidePrefs = {
  restDays: number; visibility: Visibility; spoken: boolean; spokenEveryM: number; batterySaver: boolean;
  zone: { lat: number; lng: number; m: number } | null; pins: string[]; saved: boolean;
};
