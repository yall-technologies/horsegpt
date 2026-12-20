import { FACT_TRUST, STATUS_WORDS } from "../domain/wiki-core";
import { Icon, type IconName } from "@core/ui/icons";
import { cx } from "@core/ui/cx";

const BARE_5 = 5;
const LOOK: Record<number, { icon: IconName; cls: string }> = {
  5: { icon: "shield", cls: "bg-ok-soft text-ok border-ok-line" },
  4: { icon: "check", cls: "bg-ok-soft text-ok border-ok-line" },
  3: { icon: "database", cls: "bg-info-soft text-info border-info-line" },
  2: { icon: "globe", cls: "bg-soft text-ink border-line" },
  1: { icon: "help", cls: "bg-card text-muted border-dashed border-dash" },
};

// How sure we are, in words: "Our results, official source". Level 5 is the highest.
export function FactTrust({ level }: { level: number }) {
  const l = Math.min(BARE_5, Math.max(1, Math.round(level)));
  const look = LOOK[l] ?? LOOK[1]!;
  const trust = FACT_TRUST[l] ?? FACT_TRUST[1]!;
  return (
    <span title={trust.what} className={cx("inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] border px-2 py-0.5 text-[13.5px] font-semibold leading-5", look.cls)}>
      <Icon name={look.icon} size={15} />{trust.name}
    </span>
  );
}

export function FactStatus({ status }: { status: string }) {
  const warn = status === "disputed" || status === "pending";
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-[8px] border px-2 py-0.5 text-[13.5px] font-semibold leading-5",
      warn ? "bg-gold-soft text-gold-ink border-gold-line" : "bg-card text-ink border-line")}>
      {warn && <Icon name="clock" size={15} />}{STATUS_WORDS[status] ?? status}
    </span>
  );
}
