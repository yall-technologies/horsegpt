// The member's plan and question limit in one line, so "how many questions can I ask?" gets the real number.
export type PlanNow = { plan_name: string; daily_cap: number | null; questions_left_today: number | null };

export function planNote(p: PlanNow | null | undefined): string | null {
  if (!p || p.daily_cap == null) return null;
  const left = p.questions_left_today == null ? "" : `, ${p.questions_left_today} left today`;
  return `\nThis member's plan is ${p.plan_name}: ${p.daily_cap} questions a day${left}. Only if they ask about their question limit, give these numbers and never say there is no limit. For any other question, leave the plan and the limit out of the answer.`;
}

export const adminLimitNote = (limit: number) =>
  `\nThis member is an admin: the plan's daily number doesn't apply, only the safety limit of ${limit} questions in any 24 hours. Say so only if they ask about their question limit.`;
