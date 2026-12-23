import type { ReactNode } from "react";
import { cx } from "@core/ui/cx";

const TONES = {
  neutral: "bg-soft text-ink",
  sample: "bg-gold-soft text-gold-ink",
  ok: "bg-ok-soft text-ok",
  warn: "bg-gold-soft text-gold-ink",
  danger: "bg-error-soft text-error",
  teal: "bg-teal-soft text-teal-dark",
  gold: "bg-gold text-ink",
} as const;

// Small label: "Sample barn", "Coming soon", statuses. Never color alone: the words say it.
export function Badge({ tone = "neutral", children, className }: { tone?: keyof typeof TONES; children: ReactNode; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12.5px] font-semibold leading-5", TONES[tone], className)}>
      {children}
    </span>
  );
}
