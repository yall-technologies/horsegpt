import { cx } from "@/components/ui/cx";

// "Check 2 of 5": segments filled as questions are answered. The words carry it; the bar only echoes them.
export function ReviewProgress({ answered, total, className }: { answered: number; total: number; className?: string }) {
  if (!total) return null;
  const done = answered >= total;
  const label = done ? "All checked. Ready to save" : answered === 0 ? `${total} quick ${total === 1 ? "check" : "checks"} before I save` : `Check ${answered + 1} of ${total}`;
  return (
    <div className={cx("flex items-center gap-3", className)}>
      <span aria-hidden="true" className="hidden gap-1.5 md:flex">
        {Array.from({ length: total }).map((_, i) => (
          <span key={i} className={cx("h-[5px] w-7 rounded-full", i < answered ? "bg-gold" : i === answered ? "bg-gold" : "bg-line")} />
        ))}
      </span>
      <span className="text-[15.5px] font-semibold text-muted md:text-[15px]">
        <span className="md:hidden">{done ? "Ready to save" : `Check ${Math.min(answered + 1, total)} of ${total}`}</span>
        <span className="hidden md:inline">{label}</span>
      </span>
    </div>
  );
}
