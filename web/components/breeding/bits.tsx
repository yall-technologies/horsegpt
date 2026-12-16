import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { cx } from "@/components/ui/cx";
import { longDate, shortDate } from "@/lib/care-dates";
import { GESTATION, PHASE_WORDS, type Countdown, type Due } from "@/lib/breeding/dates";
import { STATUS_WORDS, type BreedingStatus } from "@/lib/data/breeding";

const STATUS_TONE: Record<BreedingStatus, "neutral" | "ok" | "warn" | "danger" | "teal"> = {
  booked: "neutral", bred: "teal", in_foal: "ok", open: "warn", lost: "danger", foaled: "ok", cancelled: "neutral",
};

export function StatusBadge({ status }: { status: BreedingStatus }) {
  return <Badge tone={STATUS_TONE[status] ?? "neutral"}>{STATUS_WORDS[status] ?? status}</Badge>;
}

export const daysWords = (n: number) => (n === 0 ? "today" : n === 1 ? "tomorrow" : n === -1 ? "yesterday" : n > 0 ? `in ${n} days` : `${-n} days ago`);

/** Big countdown with the normal range and how far along she is. Words carry everything; the bar is extra. */
export function DueCountdown({ count, due, today, compact = false }: { count: Countdown; due: Due; today: string; compact?: boolean }) {
  const pct = Math.max(0, Math.min(100, Math.round((count.daysPregnant / GESTATION.typical) * 100)));
  return (
    <div className="grid gap-2">
      <p className={cx("font-bold leading-tight num", compact ? "text-[22px]" : "text-[32px] md:text-[36px]")}>{count.words}</p>
      <p className="text-[15px] text-muted">
        Due {longDate(due.due)} · normal range {shortDate(due.early, today)} to {shortDate(due.late, today)}
      </p>
      <div aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-soft">
        <div className={cx("h-full rounded-full", count.phase === "foal_watch" || count.phase === "overdue" ? "bg-gold" : "bg-teal")} style={{ width: `${pct}%` }} />
      </div>
      <p className="text-[15px]"><span className="font-semibold">Day {count.daysPregnant}</span> of about {GESTATION.typical} · {PHASE_WORDS[count.phase]}
        {count.phase !== "foal_watch" && count.phase !== "overdue" && count.phase !== "past_range" ? <> · foal watch from {shortDate(due.foalWatch, today)}</> : null}</p>
    </div>
  );
}

export function Section({ id, title, children, action, sub }: { id: string; title: string; children: ReactNode; action?: ReactNode; sub?: ReactNode }) {
  return (
    <section aria-labelledby={id} className="grid gap-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id={id}>{title}</h2>
          {sub && <p className="mt-0.5 text-[15px] text-muted">{sub}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** A tucked-away form: one line until opened, so the screen stays calm. */
export function Disclosure({ summary, children, open = false, id }: { summary: string; children: ReactNode; open?: boolean; id?: string }) {
  return (
    <details id={id} open={open} className="group rounded-[16px] border border-line bg-card">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 font-semibold md:px-5 [&::-webkit-details-marker]:hidden">
        {summary}
        <span aria-hidden="true" className="text-muted transition-transform group-open:rotate-45 text-[22px] leading-none">+</span>
      </summary>
      <div className="border-t border-line px-4 py-4 md:px-5">{children}</div>
    </details>
  );
}

export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[14px] text-muted">{label}</dt>
      <dd className="font-semibold long-text">{children}</dd>
    </div>
  );
}

export function GuidanceNote({ children }: { children: ReactNode }) {
  return <p className="rounded-[12px] border border-gold-line bg-gold-soft px-3 py-2 text-[15px]"><span className="font-semibold">Guidance, not a vet&apos;s plan. </span>{children}</p>;
}
