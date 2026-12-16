import type { SourceKind, SourceTag as Tag } from "@/lib/extract/core";
import { Icon, type IconName } from "@/components/ui/icons";
import { cx } from "@/components/ui/cx";

// Where a fact came from, in words: "From registration paper", "From Equistat PDF", "Registry data",
// "You confirmed". The words carry the meaning; the tint only groups them.
const LOOK: Record<SourceKind, { icon: IconName; cls: string }> = {
  paper: { icon: "doc", cls: "bg-[#EEF1F8] text-[#283559] border-[#D5DBEC]" },
  report: { icon: "doc", cls: "bg-[#EEF1F8] text-[#283559] border-[#D5DBEC]" },
  upload: { icon: "doc", cls: "bg-[#EEF1F8] text-[#283559] border-[#D5DBEC]" },
  registry: { icon: "database", cls: "bg-teal-soft text-teal-dark border-[#BFDDD8]" },
  confirmed: { icon: "check", cls: "bg-gold-soft text-ink border-gold-line" },
  web: { icon: "globe", cls: "bg-soft text-ink border-line" },
};

export function SourceTag({ source, className }: { source: Tag; className?: string }) {
  const l = LOOK[source.kind] ?? LOOK.upload;
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-[8px] border px-2 py-0.5 text-[13.5px] font-semibold leading-5 md:text-[13px]", l.cls, className)}>
      <Icon name={l.icon} size={15} />
      {source.label}
    </span>
  );
}

export function SourceTags({ sources, className }: { sources: Tag[]; className?: string }) {
  const seen = new Set<string>();
  const list = sources.filter((s) => (seen.has(s.label) ? false : (seen.add(s.label), true)));
  if (!list.length) return null;
  return (
    <span className={cx("inline-flex flex-wrap items-center gap-1.5", className)}>
      <span className="sr-only">Sources:</span>
      {list.map((s) => <SourceTag key={s.label} source={s} />)}
    </span>
  );
}

// "98%" next to a fact read from a paper: how sure the reading is.
export function Confidence({ value }: { value: number | null | undefined }) {
  if (value == null) return null;
  const n = Math.round(value * 100);
  return (
    <span className="ml-2 inline-flex items-center rounded-[8px] bg-teal-soft px-2 py-0.5 align-[2px] text-[13px] font-bold leading-5 text-teal-dark num"
      title={`${n}% sure of this reading`}>
      {n}%<span className="sr-only"> sure</span>
    </span>
  );
}
