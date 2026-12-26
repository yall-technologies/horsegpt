// The riding app's lists (table ride_lists): built-in rows Admin edits, and each member's own. The shape of each list's detail.
export type GaitName = "stand" | "walk" | "trot" | "canter" | "gallop";
export type SessionStep = { gait: GaitName; minutes: number };
export type PlanTemplateItem = { day: number; exercise: string; minutes: number };
export type FitnessDay = { day: number; title: string; minutes: number; moves: string[] };
export type ListDetail = {
  goal_type: { app?: string; subject?: "horse" | "rider" | "barn" | "business"; words?: string[] };
  day_type: { kind?: string };
  exercise: { code?: string; group?: string; minutes?: number; how?: string; video?: string };
  fitness_program: { why?: string; sessions?: FitnessDay[] };
  workout_group: Record<string, never>;
  pattern: { marks?: string[]; note?: string; shape?: [number, number][] };
  gait_band: { words?: string[]; stand?: number; walk?: number; trot?: number; canter?: number };
  trail_word: { warn?: boolean };
  badge: { measure?: string; at?: number; how?: string };
  level: { at?: number };
  drill: { match?: string };
  session: { steps?: SessionStep[]; about?: string };
  plan_template: { subject?: "horse" | "rider"; weeks?: number; about?: string; items?: PlanTemplateItem[] };
};
export type RideList = keyof ListDetail;
export type ListEntry<L extends RideList> = { id: string; key: string; label: string; detail: ListDetail[L]; mine: boolean; builtIn: boolean; isPublic: boolean };
/** The lists a member can add their own entries to. The database refuses the rest. */
export const OWN_LISTS = ["goal_type", "day_type", "exercise", "drill", "session"] as const satisfies readonly RideList[];
export type OwnList = (typeof OWN_LISTS)[number];

const KEY_LENGTH = 40;
/** "Hill work!" becomes "hill_work". Empty when nothing usable is left. */
export const listKey = (label: string) => label.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, KEY_LENGTH);
export const entryLabel = <L extends RideList>(list: readonly ListEntry<L>[], key: string | null | undefined) => list.find((e) => e.key === key)?.label ?? null;
