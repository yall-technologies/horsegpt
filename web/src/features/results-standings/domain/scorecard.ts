// W39 (R24): how a score was made. Each judge's total, the maneuver or obstacle scores, penalties and phase, with
// missing judges shown as gaps (never guessed), and for a judge page how far a judge sits from the panel average.
// Pure; scorecards come from the source as posted (run_scores), and a source without them says so.

export type ScoreRow = { run_kind: string; run_ref: string; judge_no: number | null; judge_ref: string | null; judge_name: string | null;
  total: number | null; parts: unknown[]; penalties: number | null; phase: string | null; source_url: string | null };
export type Part = { label: string; score: number | null };
export type Card = { judges: (ScoreRow | null)[]; labels: string[]; missing: number };

// Parts come as numbers or { label, score } objects; anything else shows as a gap.
export function partsOf(row: ScoreRow): Part[] {
  return row.parts.map((p, i) => {
    if (typeof p === "number") return { label: `${i + 1}`, score: p };
    if (p && typeof p === "object") {
      const o = p as Record<string, unknown>;
      const score = typeof o.score === "number" ? o.score : null;
      return { label: typeof o.label === "string" && o.label ? o.label : `${i + 1}`, score };
    }
    return { label: `${i + 1}`, score: null };
  });
}

// Judges in panel order (1..highest judge number); a number with no row is a gap.
export function cardOf(rows: ScoreRow[]): Card {
  const numbered = rows.filter((r) => r.judge_no != null);
  const top = Math.max(0, ...numbered.map((r) => r.judge_no!));
  const judges = numbered.length
    ? Array.from({ length: top }, (_, i) => numbered.find((r) => r.judge_no === i + 1) ?? null)
    : rows;
  const labels = [...new Set(judges.flatMap((j) => (j ? partsOf(j).map((p) => p.label) : [])))];
  return { judges, labels, missing: judges.filter((j) => j == null).length };
}

// For each run a judge scored: their total minus the panel average for that run (positive = scored higher).
export function judgeSpread(mine: ScoreRow[], panel: ScoreRow[]): { run_ref: string; diff: number }[] {
  return mine.filter((m) => m.total != null).flatMap((m) => {
    const others = panel.filter((p) => p.run_kind === m.run_kind && p.run_ref === m.run_ref && p.total != null);
    if (others.length < 2) return [];
    const avg = others.reduce((a, p) => a + p.total!, 0) / others.length;
    return [{ run_ref: m.run_ref, diff: m.total! - avg }];
  });
}
