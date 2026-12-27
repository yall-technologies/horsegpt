"use server";
import { redirect } from "next/navigation";
import { after, dropRow } from "@core/data/rows";
import { id, LOST, say, type FormResult } from "@core/forms/read";

const TABLES = { applicant: "crew_applicants", reference: "crew_references", offer: "crew_offers", paper: "crew_paper_marks", housing: "crew_housing", stay: "crew_stays", agreement: "crew_agreements", credit: "crew_credits" } as const;
const PAGES = ["/crew", "/crew/papers", "/crew/housing", "/crew/hiring", "/crew/hiring/[id]", "/crew/people/[id]"];
/** Removes one saved row of CrewPay. Somebody who asked for a job takes their references and offers along. */
export async function removeCrewRow(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id"), what = String(f.get("what") ?? "");
  if (!row || !Object.hasOwn(TABLES, what)) return say(false, LOST);
  const r = await dropRow(TABLES[what as keyof typeof TABLES], row);
  if (r.ok && what === "applicant") redirect("/crew/hiring");
  return after(r, "Removed.", ...PAGES);
}
