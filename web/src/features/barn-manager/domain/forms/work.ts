import type { FieldSpec, FormSpec, Values } from "../spec";

const CHORE_MORE = [
  { key: "place_id", label: "Where", kind: "choice", from: "places", none: "Anywhere", half: true },
  { key: "count_total", label: "How many", kind: "whole", min: 1, max: 10000, hint: "For example 12 stalls. People type how many they did.", half: true },
  { key: "needs_photo", label: "Needs a photo when it's done", kind: "check" },
  { key: "for_kids", label: "A chore for kids, with fun points", kind: "check" },
  { key: "points", label: "Fun points", kind: "whole", min: 0, max: 1000, hint: "Points are only for fun. They are never money." },
] as const satisfies readonly FieldSpec[];
const choreMore = { table: "chore_details", one: "event_id", title: "Chore details", save: "Save", saved: "Chore details saved.", prep: (v: Values) => ({ ...v, points: v.points ?? 0 }) } as const;

const REPEATS = [
  { value: "none", label: "Just once" }, { value: "daily", label: "Every day" }, { value: "weekly", label: "Every week" }, { value: "monthly", label: "Every month" },
  { value: "quarterly", label: "Every 3 months" }, { value: "yearly", label: "Every year" }, { value: "days", label: "Every so many days" },
] as const;
export const PRIORITIES = [{ value: "1", label: "Fix it now" }, { value: "2", label: "This week" }, { value: "3", label: "When there is time" }, { value: "4", label: "Someday" }] as const;
export const REPAIR_STATES = [{ value: "open", label: "To do" }, { value: "doing", label: "Being fixed" }, { value: "waiting", label: "Waiting on parts or a pro" }] as const;

/** How a checklist comes back. "Every day" still follows the weekdays picked on the checklist itself. */
export const ROUND_REPEATS = [
  { value: "daily", label: "On its weekdays" }, { value: "days", label: "Every so many days" }, { value: "monthly", label: "Every month" },
  { value: "quarterly", label: "Every 3 months" }, { value: "yearly", label: "Every year" }, { value: "none", label: "One day only" },
] as const;

export const WORK_FORMS = {
  repair: {
    table: "barn_repairs", title: "Report something broken", change: "Change the repair", saved: "Repair saved.", gone: "Repair removed.",
    fields: [
      { key: "title", label: "What is broken", kind: "text", required: true, max: 120, ex: "Gate latch won't hold" },
      { key: "photo_paths", label: "Photos", kind: "photos" },
      { key: "priority", label: "How soon", kind: "choice", fixed: PRIORITIES, starts: "2", half: true },
      { key: "state", label: "Where it stands", kind: "choice", fixed: REPAIR_STATES, half: true },
      { key: "place_id", label: "Where", kind: "choice", from: "places", none: "Not in an area", half: true },
      { key: "equipment_id", label: "Which tool or machine", kind: "choice", from: "tools", none: "Not a machine", half: true },
      { key: "user_id", label: "Who fixes it", kind: "choice", from: "people", none: "Nobody yet", half: true },
      { key: "outside_pro", label: "Or an outside pro", kind: "text", max: 120, half: true },
      { key: "due_on", label: "Fix by", kind: "date", half: true },
      { key: "cost_cents", label: "Cost", kind: "money", half: true },
      { key: "repeat_every", label: "Comes back", kind: "choice", fixed: REPEATS, half: true },
      { key: "repeat_days", label: "Every how many days", kind: "whole", min: 1, half: true },
      { key: "details", label: "More about it", kind: "long", max: 2000 },
    ],
    prep: (v) => ({ ...v, ...(v.repeat_every === "days" ? {} : { repeat_days: null }) }),
  },
  repairDone: {
    fn: "barn_repair_done", title: "Mark it fixed", save: "It's fixed", saved: "Marked fixed.",
    fields: [{ key: "on", label: "Fixed on", kind: "date", required: true }, { key: "cents", label: "What it cost", kind: "money" }],
  },
  checklistMore: {
    table: "checklists", title: "When and where it runs", save: "Save", saved: "Checklist saved.",
    fields: [
      { key: "kind_key", label: "Kind of checklist", kind: "choice", from: "checklistKinds", none: "No kind", half: true },
      { key: "place_id", label: "Where", kind: "choice", from: "places", none: "Anywhere", half: true },
      { key: "repeat_every", label: "Comes back", kind: "choice", fixed: ROUND_REPEATS, half: true },
      { key: "starts_on", label: "First day", kind: "date", half: true },
      { key: "repeat_days", label: "Every how many days", kind: "whole", min: 2, max: 3650, half: true },
      { key: "in_order", label: "Do the steps in order", kind: "check", hint: "Step 2 opens after step 1 is ticked." },
    ],
  },
  shiftTemplate: {
    table: "shift_templates", title: "Add a usual shift", change: "Change the usual shift", saved: "Usual shift saved.", gone: "Usual shift removed.",
    fields: [
      { key: "name", label: "Name", kind: "text", required: true, max: 80, ex: "Morning crew" },
      { key: "starts", label: "Starts", kind: "time", required: true, half: true },
      { key: "ends", label: "Ends", kind: "time", required: true, half: true },
      { key: "days", label: "Days", kind: "days" },
      { key: "people", label: "How many people it needs", kind: "whole", min: 1, max: 100, starts: 1 },
    ],
  },
  swapAsk: {
    fn: "shift_swap_ask", title: "Ask somebody to take this shift", save: "Ask the team", saved: "Asked. You still have the shift until a manager says yes.",
    fields: [{ key: "note", label: "Note", kind: "text", max: 300 }],
  },
  fieldJob: {
    table: "field_jobs", title: "Plan field work", change: "Change the field work", saved: "Field work saved.", gone: "Field work removed.",
    fields: [
      { key: "place_id", label: "Which field", kind: "choice", from: "places", required: true, half: true },
      { key: "job_key", label: "Job", kind: "choice", from: "fieldJobs", half: true },
      { key: "on_date", label: "Day", kind: "date", required: true, half: true },
      { key: "at_time", label: "Time", kind: "time", half: true },
      { key: "hours", label: "Hours", kind: "number", min: 0, half: true },
      { key: "cutting", label: "Which cutting", kind: "whole", min: 1, max: 12, half: true },
      { key: "user_id", label: "Who", kind: "choice", from: "people", none: "Nobody yet", half: true },
      { key: "equipment_id", label: "With which machine", kind: "choice", from: "tools", none: "None", half: true },
      { key: "note", label: "Note", kind: "text", max: 500 },
    ],
  },
  fieldDone: {
    fn: "field_job_done", title: "Mark it done", save: "It's done", saved: "Marked done.",
    fields: [
      { key: "bales", label: "Bales made", kind: "number", min: 0, hint: "Leave it empty when there are none." },
      { key: "item", label: "Add them to which hay in stock", kind: "choice", from: "stock", none: "Don't add them to stock" },
    ],
  },
  choreMore: { ...choreMore, fields: CHORE_MORE },
  // The same boxes and the price, for people with money access. Without it the form never sends a price, so saving can't change one.
  choreMorePriced: {
    ...choreMore,
    fields: [
      ...CHORE_MORE,
      { key: "client_user_id", label: "Charge a client for it", kind: "choice", from: "clients", none: "No charge", half: true },
      { key: "charge_cents", label: "How much", kind: "money", half: true },
    ],
  },
  choreReport: {
    fn: "chore_report", title: "How did it go", save: "Mark it done", saved: "Done. Thank you.",
    fields: [
      { key: "count", label: "How many you did", kind: "whole", min: 0, max: 10000 },
      { key: "photo", label: "Photo", kind: "file" },
      { key: "note", label: "Note", kind: "text", max: 500 },
    ],
  },
} as const satisfies Record<string, FormSpec>;
