// The month and day of an event, like a calendar page. Decorative: the full date is written next to it.
export function DateTile({ ymd }: { ymd: string }) {
  const d = new Date(`${ymd}T12:00:00Z`);
  const part = (o: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-US", { ...o, timeZone: "UTC" });
  return (
    <span aria-hidden="true" className="grid w-12 shrink-0 text-center leading-none">
      <span className="text-[12px] font-semibold uppercase text-error">{part({ month: "short" })}</span>
      <span className="num mt-1 text-[24px] font-bold tracking-[-.02em]">{part({ day: "numeric" })}</span>
    </span>
  );
}
