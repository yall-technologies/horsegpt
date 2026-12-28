import "server-only";
import { addDays, timeIn, ymdIn, zonedToUtc } from "@/lib/care-dates";
import type { Report } from "../domain/csv";
import { MOVES } from "../domain/forms/stock";
import { PRIORITIES, REPAIR_STATES } from "../domain/forms/work";
import { labelOf } from "../domain/lists";
import type { ReportKey } from "../domain/reports";
import { amount, dollars } from "../domain/say";
import type { ChoreReport } from "./chores";
import { careSheets, type HorseJob } from "./horse-cards";
import { barnHorses } from "./horses";
import { optionsFor } from "./options";
import { peopleNames } from "./people";
import { pins } from "./places";
import { allRepairs } from "./repairs";
import { barnRows } from "./rows";
import { stockMore, stockMoves } from "./stock";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";

export type Span = { barn: string; from: string; to: string; tz: string; today: string };
const CENTS = 100;
const money = (cents: number | null) => (cents === null ? "" : Number(cents) / CENTS);
const somebody = "Somebody who left";
const between = ({ from, to, tz }: Span) => ({ from: zonedToUtc(from, "00:00", tz), to: zonedToUtc(addDays(to, 1), "00:00", tz) });

async function chores(s: Span): Promise<Report> {
  const { sb } = await db();
  const [names, done] = await Promise.all([peopleNames(s.barn, null), barnRows<ChoreReport>("chore_reports", "event_id,occurs_at,user_id,state,count_done,photo_path,note,points", s.barn, { eq: { state: "done" }, from: { occurs_at: between(s).from }, to: { occurs_at: between(s).to }, order: "occurs_at", newest: true })]);
  const ids = [...new Set(done.rows.map((r) => r.event_id))];
  const titles = new Map(ids.length ? (await loadRows<{ id: string; title: string }>(sb.from("calendar_events").select("id,title").in("id", ids))).rows.map((e) => [e.id, e.title]) : []);
  return { columns: ["Day", "Chore", "Who", "How many", "Note"], total: `${done.rows.length} done`, rows: done.rows.map((r) => [ymdIn(r.occurs_at, s.tz), titles.get(r.event_id) ?? "A chore", names.get(r.user_id) ?? somebody, r.count_done ?? "", r.note ?? ""]) };
}

async function care(s: Span): Promise<Report> {
  const [names, ticks, jobs, horses, options] = await Promise.all([
    peopleNames(s.barn, null), barnRows<{ job_id: string; on_date: string; minutes: number | null; note: string | null; created_by: string | null }>("barn_job_ticks", "job_id,on_date,minutes,note,created_by", s.barn, { from: { on_date: s.from }, to: { on_date: s.to }, order: "on_date", newest: true }),
    barnRows<HorseJob>("barn_horse_jobs", "id,animal_id,duty_key,user_id,days,at_time,minutes,note", s.barn), barnHorses(s.barn), optionsFor(s.barn, ["duties"]),
  ]);
  const minutes = ticks.rows.reduce((n, t) => n + (t.minutes ?? 0), 0);
  return {
    columns: ["Day", "Horse", "Job", "Who", "Minutes", "Note"], total: `${ticks.rows.length} done${minutes ? `, ${amount(minutes)} minutes` : ""}`,
    rows: ticks.rows.map((t) => {
      const job = jobs.rows.find((j) => j.id === t.job_id);
      return [t.on_date, horses.find((h) => h.id === job?.animal_id)?.name ?? "A horse that left", labelOf(options.duties, job?.duty_key), names.get(t.created_by ?? "") ?? somebody, t.minutes ?? "", t.note ?? ""];
    }),
  };
}

async function stock(s: Span): Promise<Report> {
  const [names, moves, items] = await Promise.all([peopleNames(s.barn, null), stockMoves(s.barn, between(s).from), stockMore(s.barn)]);
  const rows = moves.filter((m) => m.created_at < between(s).to);
  return {
    columns: ["Day", "Item", "What happened", "Change", "Left after", "Unit", "Who", "Note"], total: `${rows.length} changes`,
    rows: rows.map((m) => { const item = items.find((i) => i.id === m.item_id); return [ymdIn(m.created_at, s.tz), item?.name ?? "An item that was removed", m.why === "count" ? "Counted" : labelOf(MOVES, m.why), Number(m.change), Number(m.left_after), item?.unit ?? "", names.get(m.created_by ?? "") ?? somebody, m.note ?? ""]; }),
  };
}

async function repairs(s: Span): Promise<Report> {
  const [names, all, options] = await Promise.all([peopleNames(s.barn, null), allRepairs(s.barn), optionsFor(s.barn, ["places", "tools"])]);
  const day = (iso: string | null) => (iso ? ymdIn(iso, s.tz) : "");
  const rows = all.rows.filter((r) => day(r.created_at) <= s.to && (r.state !== "done" || day(r.done_at) >= s.from));
  return {
    columns: ["Told on", "What", "Where", "Tool or machine", "How soon", "Where it stands", "Who", "Fixed on", "Cost"], total: `${dollars(rows.reduce((n, r) => n + Number(r.cost_cents ?? 0), 0))} spent`,
    rows: rows.map((r) => [day(r.created_at), r.title, options.places.find((p) => p.value === r.place_id)?.label ?? "", options.tools.find((t) => t.value === r.equipment_id)?.label ?? "", labelOf(PRIORITIES, String(r.priority)), labelOf(REPAIR_STATES, r.state), names.get(r.user_id ?? "") ?? r.outside_pro ?? "", day(r.done_at), money(r.cost_cents)]),
  };
}

async function fields(s: Span): Promise<Report> {
  const [jobs, options] = await Promise.all([barnRows<{ on_date: string; place_id: string; job_key: string; hours: number | null; cutting: number | null; bales: number | null; done_at: string | null; note: string | null }>("field_jobs", "on_date,place_id,job_key,hours,cutting,bales,done_at,note", s.barn, { from: { on_date: s.from }, to: { on_date: s.to }, order: "on_date" }), optionsFor(s.barn, ["places", "fieldJobs"])]);
  return {
    columns: ["Day", "Field", "Job", "Hours", "Cutting number", "Bales", "Done", "Note"], total: `${amount(jobs.rows.reduce((n, j) => n + Number(j.bales ?? 0), 0))} bales`,
    rows: jobs.rows.map((j) => [j.on_date, labelOf(options.places, j.place_id), labelOf(options.fieldJobs, j.job_key), j.hours ?? "", j.cutting ?? "", j.bales ?? "", j.done_at ? "Yes" : "No", j.note ?? ""]),
  };
}

async function horses(s: Span): Promise<Report> {
  const sheets = await careSheets(s.barn, s.today);
  return { columns: ["Horse", "Place", "Wears for turnout", "Handling"], total: `${sheets.length} horses`, rows: sheets.map((h) => [h.name, h.place ?? "", h.card?.turnout_gear ?? "", h.card?.handling ?? ""]) };
}

async function codes(s: Span): Promise<Report> {
  const { sb } = await db();
  const [names, spots, looks] = await Promise.all([peopleNames(s.barn, null), pins(s.barn), loadRows<{ pin_id: string; user_id: string | null; at: string }>(sb.from("barn_code_looks").select("pin_id,user_id,at").eq("barn_id", s.barn).gte("at", between(s).from).lt("at", between(s).to).order("at", { ascending: false }))]);
  return { columns: ["Day", "Time", "Which code", "Who looked"], total: `${looks.rows.length} looks`, rows: looks.rows.map((l) => [ymdIn(l.at, s.tz), timeIn(l.at, s.tz), spots.find((p) => p.id === l.pin_id)?.name ?? "A spot that was removed", names.get(l.user_id ?? "") ?? somebody]) };
}

const MAKE: Record<ReportKey, (s: Span) => Promise<Report>> = { chores, care, stock, repairs, fields, horses, codes };
export const makeReport = (key: ReportKey, span: Span) => MAKE[key](span);
