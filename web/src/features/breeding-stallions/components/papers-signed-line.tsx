import { longDate, timeIn, ymdIn } from "@/lib/care-dates";

/** "Signed by ... on ... at ..." in the reader's own time zone. */
export function SignedLine({ who, name, at, tz, forMinor = false }: { who: string; name: string; at: string; tz: string; forMinor?: boolean }) {
  return (
    <p className="long-text">
      <span className="text-muted">{who}: </span><span className="font-semibold">{name}</span>
      {forMinor ? ", signed by a linked parent" : ""}, {longDate(ymdIn(at, tz))} at {timeIn(at, tz)}
    </p>
  );
}
