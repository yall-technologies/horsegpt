// The columns each CrewPay screen reads. The database's access rules decide which rows come back.
export type Worker = { id: string; name: string; worker_type: string; pay_by: string; rate_cents: number; phone: string | null; user_id: string | null; archived_at: string | null };
export type Setup = { id: string; work_state: string; work_kind: string; week_starts: number; week_changes: { from: string; starts: number }[] };
export type Terms = {
  id: string; crew_id: string; work_state: string | null; work_kind: string | null; no_overtime: boolean; no_overtime_why: string | null; under_18: boolean; h2a: boolean; student: boolean;
  started_on: string | null; ended_on: string | null; emergency_name: string | null; emergency_phone: string | null;
};
export type PaperKind = { id: string; label: string; help: string | null; who: string; keep_words: string | null; source_url: string | null };
export type PaperMark = { id: string; crew_id: string; paper_id: string; done_on: string; runs_out_on: string | null; kept_where: string | null };
export type Housing = { id: string; name: string; beds: number; inspected_on: string | null; notes: string | null };
export type Stay = { id: string; housing_id: string; crew_id: string; from_on: string; to_on: string | null; charge_cents: number };
export type Agreement = {
  id: string; crew_id: string; starts_on: string; ends_on: string | null; hours_week: number | null; lessons_week: number | null; lesson_cents: number | null; duties: string; gets: string | null;
  parent_name: string | null; status: string; agreed_on: string | null; agreed_name: string | null; agreed_here: boolean | null;
};
export type Credit = { id: string; on_day: string; kind: string; lessons: number; note: string | null };
export type Applicant = {
  id: string; barn_id: string | null; user_id: string | null; name: string; phone: string | null; email: string | null; for_job: string | null; stage: string; meet_at: string | null; meet_where: string | null;
  notes: string | null; crew_id: string | null; created_at: string;
};
export type Reference = { id: string; name: string; relation: string | null; phone: string | null; called_on: string | null; said: string | null; hire_again: string | null };
export type Offer = {
  id: string; title: string; worker_type: string; pay_by: string; rate_cents: number; hours_week: number | null; starts_on: string | null; housing: boolean; terms: string | null; status: string; sent_at: string | null;
  answered_at: string | null; answered_here: boolean | null; answer_note: string | null;
};
export type HourRow = {
  entry_id: string; crew_id: string | null; name: string; clock_in: string; clock_out: string | null; day: string; hours: number | null; note: string | null; ok_hours: number | null; paid: boolean; by_hour: boolean;
  was_in: string | null; was_out: string | null;
};
export type Run = { id: string; from_on: string; through_on: string; status: string; approved_at: string | null; paid_on: string | null; paid_how: string | null };
export type Week = {
  week: string; through: string; both_ways: boolean; hours: number; overtime: number; double: number; extra_cents: number; rule_state: string; week_after: number | null; day_after: number | null; double_after: number | null; seventh_day: boolean;
  times: number; double_times: number; work_kind: string;
};
export type RunLine = {
  id: string; run_id: string; crew_id: string; hours: number; overtime_hours: number; double_hours: number; work_cents: number; extra_cents: number; add_cents: number; add_why: string | null; off_cents: number;
  off_why: string | null; total_cents: number; weeks: Week[]; flags: string[]; paid_id: string | null;
};
export const COLS = {
  worker: "id,name,worker_type,pay_by,rate_cents,phone,user_id,archived_at",
  setup: "id,work_state,work_kind,week_starts,week_changes",
  terms: "id,crew_id,work_state,work_kind,no_overtime,no_overtime_why,under_18,h2a,student,started_on,ended_on,emergency_name,emergency_phone",
  kind: "id,label,help,who,keep_words,source_url",
  mark: "id,crew_id,paper_id,done_on,runs_out_on,kept_where",
  housing: "id,name,beds,inspected_on,notes",
  stay: "id,housing_id,crew_id,from_on,to_on,charge_cents",
  agreement: "id,crew_id,starts_on,ends_on,hours_week,lessons_week,lesson_cents,duties,gets,parent_name,status,agreed_on,agreed_name,agreed_here",
  credit: "id,on_day,kind,lessons,note",
  applicant: "id,barn_id,user_id,name,phone,email,for_job,stage,meet_at,meet_where,notes,crew_id,created_at",
  reference: "id,name,relation,phone,called_on,said,hire_again",
  offer: "id,title,worker_type,pay_by,rate_cents,hours_week,starts_on,housing,terms,status,sent_at,answered_at,answered_here,answer_note",
  run: "id,from_on,through_on,status,approved_at,paid_on,paid_how",
  line: "id,run_id,crew_id,hours,overtime_hours,double_hours,work_cents,extra_cents,add_cents,add_why,off_cents,off_why,total_cents,weeks,flags,paid_id",
} as const;
