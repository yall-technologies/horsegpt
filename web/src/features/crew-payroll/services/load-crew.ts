import "server-only";
import { addDays, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { liveNumbers } from "@core/policy/live";
import type { Book } from "@features/money";
import { LIST } from "../config/limits";
import { papersFor, paperState } from "../domain/papers";
import { COLS, type PaperKind, type PaperMark, type Setup, type Terms, type Worker } from "./rows";

/** Everybody one place pays, with what differs for each and how their papers stand. */
export async function loadCrew(book: Book) {
  const [{ sb }, tz, n] = await Promise.all([db(), getTz(), liveNumbers(["crewpay_soon_days"] as const)]);
  const today = todayIn(tz), until = addDays(today, n.crewpay_soon_days);
  const crew = sb.from("money_crew").select(COLS.worker), setup = sb.from("crew_setup").select(COLS.setup);
  const [people, setups, kinds, young] = await Promise.all([
    loadRows<Worker>((book.barnId ? crew.eq("barn_id", book.barnId) : crew.is("barn_id", null).eq("created_by", book.ownerId)).order("name").limit(LIST.people)),
    loadRows<Setup>((book.barnId ? setup.eq("barn_id", book.barnId) : setup.is("barn_id", null).eq("created_by", book.ownerId)).limit(1)),
    loadRows<PaperKind>(sb.from("crew_paper_kinds").select(COLS.kind).eq("active", true).order("sort_order")),
    loadRows<string>(sb.rpc("crew_young_list", { p_barn: book.barnId })),
  ]);
  const ids = people.rows.map((p) => p.id);
  const none = { rows: [], state: "ok" as const };
  const [terms, marks] = ids.length ? await Promise.all([
    loadRows<Terms>(sb.from("crew_terms").select(COLS.terms).in("crew_id", ids)),
    loadRows<PaperMark>(sb.from("crew_paper_marks").select(COLS.mark).in("crew_id", ids)),
  ]) : [none, none];
  const youngOnes = new Set(young.rows);
  const list = people.rows.map((w) => {
    const t = (terms.rows as Terms[]).find((x) => x.crew_id === w.id), isYoung = youngOnes.has(w.id);
    const papers = papersFor(kinds.rows, w, t, isYoung).map((kind) => {
      const mark = (marks.rows as PaperMark[]).find((m) => m.crew_id === w.id && m.paper_id === kind.id);
      return { kind, mark, state: paperState(mark, today, until) };
    });
    return { w, t, young: isYoung, papers, open: papers.filter((p) => p.state !== "ok").length };
  });
  return { today, tz, setup: setups.rows[0], here: list.filter((p) => !p.w.archived_at), away: list.filter((p) => p.w.archived_at),
    failed: [people, setups, kinds, young, terms, marks].some((r) => r.state !== "ok") };
}
export type Crew = Awaited<ReturnType<typeof loadCrew>>;
export type CrewPerson = Crew["here"][number];
