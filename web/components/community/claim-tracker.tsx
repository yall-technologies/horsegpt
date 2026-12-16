import { CLAIM_STATUS, claimSteps, type ClaimStatus } from "@/lib/community-core";
import { Icon } from "@/components/ui/icons";
import { cx } from "@/components/ui/cx";

const day = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

// Filed -> In review -> Decided (-> Appeal), with the expected date. Words and marks, not color alone.
export function ClaimTracker({ status, expectedBy, className }: { status: ClaimStatus; expectedBy?: string | null; className?: string }) {
  const steps = claimSteps(status);
  return (
    <div className={cx("grid gap-2", className)}>
      <ol className="flex flex-wrap items-center gap-x-1 gap-y-2" aria-label="Claim progress">
        {steps.map((s, i) => (
          <li key={s.key} className="flex items-center gap-1">
            <span className={cx("inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-[14.5px] font-semibold",
              s.state === "done" && "border-[#B9D8BF] bg-ok-soft text-ok",
              s.state === "now" && "border-ink bg-card text-ink",
              s.state === "next" && "border-dashed border-[#9AA3A1] bg-card text-muted")}>
              {s.state === "done" ? <Icon name="check" size={15} /> : s.state === "now" ? <Icon name="clock" size={15} /> : null}
              {s.label}
              <span className="sr-only">{s.state === "done" ? " (done)" : s.state === "now" ? " (now)" : " (next)"}</span>
            </span>
            {i < steps.length - 1 && <span aria-hidden="true" className="h-px w-3 bg-line" />}
          </li>
        ))}
      </ol>
      <p className="text-[15px]">
        <span className="font-semibold">{CLAIM_STATUS[status].label}.</span>
        {expectedBy && (status === "filed" || status === "in_review" || status === "question" || status === "appealed") && <> Expected by {day(expectedBy)}.</>}
      </p>
    </div>
  );
}
