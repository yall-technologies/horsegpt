import "server-only";
import { liveNumbers } from "@core/policy/live";

/** The numbers an admin sets for AcreBook, under short names. */
export async function loadRules() {
  const v = await liveNumbers(["acrebook_renew_days", "acrebook_soon_days", "acrebook_sales_needed", "acrebook_sales_years"]);
  return { renewDays: v.acrebook_renew_days, soonDays: v.acrebook_soon_days, sales: { needed: v.acrebook_sales_needed, years: v.acrebook_sales_years } };
}
