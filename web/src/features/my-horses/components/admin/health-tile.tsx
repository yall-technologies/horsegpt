import { linePoints, stateWord } from "../../domain/health-words";

const W = 120;
const H = 32;
const TONE: Record<string, string> = { ok: "border-teal", watch: "border-gold-line", alert: "border-line", reported: "border-line", none: "border-line" };

// One health card tile: the number, the target, the state in words (no red fills), and the last days as a line.
export function HealthTile({ label, value, target, state, line }: { label: string; value: string; target: string; state: string; line: (number | null)[] }) {
  const pts = linePoints(line, W, H);
  return (
    <div className={`grid gap-1 rounded-[16px] border-2 bg-card p-4 ${TONE[state] ?? "border-line"}`}>
      <p className="text-[15px] text-muted">{label}</p>
      <p className="text-[28px] font-semibold tabular-nums">{value}</p>
      <p className="text-[14px] text-muted">Target: {target}</p>
      <p className={`text-[15px] font-semibold ${state === "alert" ? "text-error" : state === "ok" ? "text-teal-dark" : ""}`}>{stateWord(state)}</p>
      {pts && (
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label}, last ${line.length} days`} className="text-teal">
          <polyline points={pts} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        </svg>
      )}
    </div>
  );
}
