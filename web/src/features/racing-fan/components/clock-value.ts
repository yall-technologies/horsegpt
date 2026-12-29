/** A moment as "HH:MM" in a time zone, the way a time box wants it. */
export const clockValue = (at: string, tz: string) => new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(at));
