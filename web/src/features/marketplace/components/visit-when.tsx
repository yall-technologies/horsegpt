"use client";

/** A day and time in the reader's own clock. */
export function VisitWhen({ at }: { at: string }) {
  return (
    <time dateTime={at} suppressHydrationWarning data-no-translate>
      {new Date(at).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
    </time>
  );
}
