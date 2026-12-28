/** A phone at or under this much battery is worth telling the person watching. */
export const LOW_BATTERY = 20;
const QUIET_MINUTES = 10;
export const isQuiet = (minutes: number) => minutes >= QUIET_MINUTES;
