import "server-only";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { liveNumbers } from "@core/policy/live";
import type { Book } from "@features/money";
import { LIST } from "../config/limits";
import { COLS, type Applicant } from "./rows";

/** Everybody who asked one place for a job, newest first, and the member's own job posts to bring people in from. */
export async function loadHiring(book: Book) {
  const [{ sb }, tz, n] = await Promise.all([db(), getTz(), liveNumbers(["crewpay_shown"] as const)]);
  const people = sb.from("crew_applicants").select(COLS.applicant);
  const [a, jobs] = await Promise.all([
    loadRows<Applicant>((book.barnId ? people.eq("barn_id", book.barnId) : people.is("barn_id", null).eq("created_by", book.ownerId)).order("created_at", { ascending: false }).limit(n.crewpay_shown)),
    loadRows<{ id: string; title: string }>(sb.from("job_posts").select("id,title").eq("poster_id", book.ownerId).order("created_at", { ascending: false }).limit(LIST.jobs)),
  ]);
  return { tz, people: a.rows, jobs: jobs.rows, failed: a.state !== "ok" || jobs.state !== "ok" };
}
