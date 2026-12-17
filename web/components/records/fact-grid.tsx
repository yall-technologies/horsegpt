import { cx } from "@/components/ui/cx";
import { Confidence } from "./source-tag";

export type GridFact = { label: string; value: string; confidence?: number | null; title?: string };

// Label above value, two columns on phones, up to three on wide screens. UNKNOWN stays visible, in grey.
export function FactGrid({ facts, cols = "2-3", lined, className }: { facts: GridFact[]; cols?: "2" | "2-3"; lined?: boolean; className?: string }) {
  return (
    <dl className={cx("grid grid-cols-2 gap-x-6", cols === "2-3" && "md:grid-cols-3", lined ? "gap-y-0" : "gap-y-3.5", className)}>
      {facts.map((f) => (
        <div key={f.label} className={cx("min-w-0", lined && "border-t border-line py-3")} title={f.title}>
          <dt className="text-[14.5px] text-muted md:text-[13.5px]">{f.label}</dt>
          <dd className={cx("mt-0.5 text-[17px] font-semibold leading-snug long-text md:text-[16px]", f.value === "UNKNOWN" && "font-normal text-muted")}>
            <span className={/^[\d\s.,-]+$/.test(f.value) ? "num" : undefined}>{f.value}</span>
            {f.value !== "UNKNOWN" && <Confidence value={f.confidence} />}
          </dd>
        </div>
      ))}
    </dl>
  );
}
