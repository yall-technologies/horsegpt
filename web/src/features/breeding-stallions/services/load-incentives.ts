import "server-only";
import { getTz } from "@core/config/tz";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import { todayIn } from "@/lib/care-dates";
import { upcomingForNominations } from "@/lib/data/program-deadlines";
import { checkEligibility } from "@/lib/data/stallions";
import { amountLabel, centsLabel, programSlug } from "@/lib/incentives";
import { plusDays } from "@/lib/breeding/dates";
import { appSettings } from "@/lib/breeding/settings";
import { comingDeadlines, type Coming, type Enrolled, type OwnDate } from "../domain/incentive-dates";
import { LIST_SHOWN } from "../domain/list-sizes";

/** Used only until Admin has values. */
const AHEAD = 120;
const SOON = 30;

export type MayQualify = { program: string; slug: string; due: string | null; cost: string | null };
export type HorseIncentives = { coming: Coming[]; mayQualify: MayQualify[]; ahead: number; failed: boolean };

type Name = { name: string };
type EnrolledRow = { id: string; program_id: string | null; program_name: string | null; year: number | null; paid_status: string; programs: Name | Name[] | null };
type Horse = { name: string; sire: string | null; foal_year: number | null };
type DateRow = { program_id: string; label: string; due_on: string; applies_year: number | null; fee_cents: number | null };

/** What is coming up for one horse: deadlines for its nominations, and programs it may still qualify for. */
export async function loadIncentives(animalId: string): Promise<HorseIncentives> {
  const sb = await supabaseServer();
  const [animal, enrolled, settings, tz] = await Promise.all([
    loadRows<Horse>(sb.from("animals").select("name,sire,foal_year").eq("id", animalId).limit(1)),
    loadRows<EnrolledRow>(sb.from("program_enrollments").select("id,program_id,program_name,year,paid_status,programs(name)").eq("animal_id", animalId).limit(LIST_SHOWN)),
    appSettings(),
    getTz(),
  ]);
  const today = todayIn(tz);
  const ahead = settings.number("incentive_days_ahead", AHEAD);
  const rows: Enrolled[] = enrolled.rows.map((e) => {
    const p = Array.isArray(e.programs) ? e.programs[0] : e.programs;
    return { id: e.id, programId: e.program_id, program: p?.name ?? e.program_name ?? "Program", year: e.year, paid: e.paid_status };
  });
  const ids = [...new Set(rows.flatMap((r) => r.programId ?? []))];
  const horse = animal.rows[0];

  const [own, listed, check] = await Promise.all([
    ids.length ? loadRows<DateRow>(sb.from("program_deadlines").select("program_id,label,due_on,applies_year,fee_cents")
      .in("program_id", ids).gte("due_on", today).lte("due_on", plusDays(today, ahead)).order("due_on").limit(200)) : null,
    rows.length ? upcomingForNominations(rows.map((r) => ({ id: r.id, animal_id: animalId, horse: animalId, program: r.program, year: r.year, enrollment_no: null, paid_status: r.paid, created_at: "" }))).catch(() => null) : null,
    horse?.sire && horse.foal_year ? checkEligibility(horse.name, horse.sire, Number(horse.foal_year)).catch(() => ({ rows: [], state: "error" as const })) : null,
  ]);

  const ownDates: OwnDate[] = (own?.rows ?? []).map((d) => ({ ...d, cost: centsLabel(d.fee_cents) }));
  // The published helper also returns our own dates for all my horses (by horse name); only its published rows are kept.
  const published = (listed?.rows ?? []).filter((u) => u.horse === animalId)
    .map((u) => ({ program: u.program, label: u.label, due: u.due, cost: amountLabel(u.amount), slug: u.slug }));
  const have = new Set(rows.map((r) => r.program.toLowerCase()));
  const mayQualify = (check?.rows ?? []).filter((c) => c.row.verdict === "sire_enrolled" && !c.row.foal_nominated && !have.has(c.row.program.toLowerCase()))
    .map((c) => ({ program: c.row.program, slug: c.slug ?? programSlug(c.row.program), due: c.next?.due ?? null, cost: c.next?.amountText ?? null }));

  return {
    coming: comingDeadlines({ rows, own: ownDates, listed: published, today, ahead, soon: settings.number("incentive_soon_days", SOON) }),
    mayQualify, ahead,
    failed: enrolled.state === "error" || own?.state === "error" || check?.state === "error" || (rows.length > 0 && listed === null),
  };
}
