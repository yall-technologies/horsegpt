export type Child = { child_id: string; first_name: string; last_name: string; slug: string | null; thirteen_on: string; adult_on: string; can_move: boolean; moved_at: string | null };

type Err = { code?: string; message?: string } | null;

export const said = (e: Err, fallback: string) => {
  const m = e?.message ?? "";
  if (m.includes("HG_ADULT_ONLY")) return "A parent or guardian 18 or older adds a child.";
  if (m.includes("HG_CHILD_AGE")) return "Child riders are under 18. Riders 18 and older get their own account.";
  if (m.includes("HG_CONSENT")) return "Tick the box to agree first.";
  if (m.includes("HG_CHILD_LIMIT")) return "You've added all the child riders you can.";
  if (m.includes("HG_NOT_FOUND")) return "This account is already closed.";
  if (m.includes("HG_CANNOT_REACTIVATE")) return "The 90-day window to reactivate has ended.";
  return fallback;
};
