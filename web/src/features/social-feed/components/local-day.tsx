const NOON = "T12:00:00Z";
/** A day such as "Sat, Jun 6", the same on every phone. */
export function LocalDay({ day }: { day: string }) {
  return <time dateTime={day}>{new Date(`${day}${NOON}`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" })}</time>;
}
