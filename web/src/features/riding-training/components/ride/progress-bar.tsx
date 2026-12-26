// A goal's progress bar with the numbers in words next to it.
export function ProgressBar({ pct, label, words, met }: { pct: number; label: string; words: string; met?: boolean }) {
  return (
    <div className="grid gap-1">
      <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-valuetext={words}
        className="h-3 w-full overflow-hidden rounded-full border border-line bg-soft">
        <div className={met ? "h-full bg-ok" : "h-full bg-teal"} style={{ width: `${pct}%` }} />
      </div>
      <p className="text-[15px] text-muted">{words}{met ? " · Reached" : ""}</p>
    </div>
  );
}
