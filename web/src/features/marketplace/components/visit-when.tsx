import "server-only";
import { getTz } from "@core/config/tz";

/** A day and time in the reader's own time zone. */
export async function VisitWhen({ at }: { at: string }) {
  const timeZone = await getTz();
  return (
    <time dateTime={at} data-no-translate>
      {new Date(at).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone })}
    </time>
  );
}
