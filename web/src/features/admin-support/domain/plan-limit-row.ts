// One plan's limits as the admin Plans tab sees them (columns of horsegpt.plans).
export type PlanLimitRow = {
  slug: string; name: string; per_seat: boolean; active: boolean;
  daily_cap: number; photo_pdf_per_day: number; deep_per_day: number | null; paper_reads_per_day: number;
  research_per_month: number; model_choice: boolean; priority: string; storage_gb: number;
};
export type PlanLimitKey = Exclude<keyof PlanLimitRow, "slug" | "name" | "per_seat" | "active">;
