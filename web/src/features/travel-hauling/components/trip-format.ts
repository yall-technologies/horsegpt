import { longDate, timeIn, ymdIn } from "@/lib/care-dates";

// How the trip screens say days and times.
const HM = "00:00".length;
export const clockWords = (t: string) => new Date(`1970-01-01T${t.slice(0, HM)}Z`).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "UTC" });
export const whenWords = (day: string | null, time: string | null) => [day ? longDate(day) : null, time ? clockWords(time) : null].filter(Boolean).join(" at ");
export const momentWords = (at: string, tz: string) => `${longDate(ymdIn(at, tz))}, ${timeIn(at, tz)}`;
export const daysWords = (leaveOn: string, returnOn: string | null) => `${longDate(leaveOn)}${returnOn ? ` to ${longDate(returnOn)}` : ""}`;
