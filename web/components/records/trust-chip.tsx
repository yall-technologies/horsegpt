import Link from "next/link";
import { TRUST, statusLabel, type RecordStatus, type TrustLevel } from "@/lib/community-core";
import { Icon, type IconName } from "@/components/ui/icons";
import { cx } from "@/components/ui/cx";

// Trust level on any fact (result, record line, sire, dam): "T3 Published source". The words carry the
// meaning; the look only groups them (verified = green, published = blue-grey, community = plain, unproven = dashed).
const LOOK: Record<TrustLevel, { icon: IconName; cls: string }> = {
  1: { icon: "shield", cls: "bg-ok-soft text-ok border-[#B9D8BF]" },
  2: { icon: "check", cls: "bg-ok-soft text-ok border-[#B9D8BF]" },
  3: { icon: "globe", cls: "bg-[#EEF1F8] text-[#283559] border-[#D5DBEC]" },
  4: { icon: "doc", cls: "bg-soft text-ink border-line" },
  5: { icon: "help", cls: "bg-card text-muted border-dashed border-[#9AA3A1]" },
};

export function TrustChip({ level, compact, className }: { level: TrustLevel; compact?: boolean; className?: string }) {
  const t = TRUST[level];
  const l = LOOK[level];
  return (
    <span title={t.what}
      className={cx("inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] border px-2 py-0.5 text-[13.5px] font-semibold leading-5 md:text-[13px]", l.cls, className)}>
      <Icon name={l.icon} size={15} />
      <span className="num">T{level}</span>
      {compact ? <span className="sr-only">{t.name}</span> : <span>{t.name}</span>}
    </span>
  );
}

const STATUS_TONE: Record<RecordStatus, string> = {
  pending: "bg-gold-soft text-gold-ink border-gold-line",
  official: "bg-card text-ink border-line",
  disputed: "bg-gold-soft text-gold-ink border-gold-line",
  corrected: "bg-card text-ink border-line",
  upheld: "bg-card text-ink border-line",
  final: "bg-card text-ink border-line",
};

// Where a record is in review: Pending, Official, "Disputed: evidence under review", "Corrected: was 3rd, now 2nd".
export function RecordStatusTag({ status, officialOn, was, now, className }: {
  status: RecordStatus; officialOn?: string | null; was?: string | null; now?: string | null; className?: string;
}) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-[8px] border px-2 py-0.5 text-[13.5px] font-semibold leading-5 md:text-[13px]", STATUS_TONE[status], className)}>
      {status === "disputed" && <Icon name="clock" size={15} />}
      {statusLabel(status, { officialOn, was, now })}
    </span>
  );
}

export function TrustLegendLink({ className }: { className?: string }) {
  return <Link href="/trust" className={cx("text-[15px] font-semibold", className)}>What T1 to T5 mean</Link>;
}
