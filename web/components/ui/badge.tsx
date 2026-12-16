import type { ReactNode } from "react";
import { cx } from "./cx";

const TONES = {
  neutral: "bg-soft text-ink border-line",
  sample: "bg-gold-soft text-gold-ink border-gold-line",
  ok: "bg-ok-soft text-ok border-[#B9D8BF]",
  warn: "bg-gold-soft text-gold-ink border-gold-line",
  danger: "bg-error-soft text-error border-[#E7B8B1]",
  teal: "bg-teal-soft text-teal-dark border-[#BFDDD8]",
  gold: "bg-gold text-ink border-gold",
} as const;

// Small label: "Sample barn", "Coming soon", statuses. Never color alone: the words say it.
export function Badge({ tone = "neutral", children, className }: { tone?: keyof typeof TONES; children: ReactNode; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-[10px] border px-2.5 py-0.5 text-[13px] font-semibold leading-5", TONES[tone], className)}>
      {children}
    </span>
  );
}
