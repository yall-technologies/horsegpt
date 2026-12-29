import type { HealthNumbers } from "../data/numbers";

type DueNumbers = Pick<HealthNumbers, "health_due_vaccine_days" | "health_due_coggins_days" | "health_due_farrier_days" | "health_due_deworm_days" | "health_due_dental_days" | "health_due_other_days">;
const BY_KIND: Record<string, keyof DueNumbers> = {
  vaccine: "health_due_vaccine_days", coggins: "health_due_coggins_days", health_certificate: "health_due_coggins_days", equine_passport: "health_due_coggins_days",
  farrier: "health_due_farrier_days", trim: "health_due_farrier_days", reset: "health_due_farrier_days", new_shoes: "health_due_farrier_days",
  deworm: "health_due_deworm_days", fecal_count: "health_due_deworm_days",
  dental: "health_due_dental_days", float: "health_due_dental_days", dental_exam: "health_due_dental_days",
};
/** How many days ahead this kind of care counts as due soon, as Admin set it. */
export const soonDaysFor = (kind: string, n: DueNumbers) => n[BY_KIND[kind] ?? "health_due_other_days"];
