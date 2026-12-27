import "server-only";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { isUuid } from "@core/forms/read";
import { COLS, type Applicant, type Offer, type Reference } from "./rows";

/** One person who asked for a job, with their references and every offer made to them. */
export async function loadApplicant(id: string) {
  if (!isUuid(id)) return null;
  const [{ sb }, tz] = await Promise.all([db(), getTz()]);
  const [a, refs, offers] = await Promise.all([
    loadRows<Applicant>(sb.from("crew_applicants").select(COLS.applicant).eq("id", id).limit(1)),
    loadRows<Reference>(sb.from("crew_references").select(COLS.reference).eq("applicant_id", id).order("created_at")),
    loadRows<Offer>(sb.from("crew_offers").select(COLS.offer).eq("applicant_id", id).order("created_at", { ascending: false })),
  ]);
  const failed = [a, refs, offers].some((r) => r.state !== "ok"), person = a.rows[0];
  return person || failed ? { tz, today: todayIn(tz), person, refs: refs.rows, offers: offers.rows, failed } : null;
}
