import type { Group } from "../../domain/exercises";

export type BuilderExercise = { key: string; label: string; detail: { code?: string; group?: string; minutes?: number; how?: string } };
export type BuilderSession = { key: string; label: string; minutes: number };
export type BuilderTemplate = { key: string; label: string; subject: "horse" | "rider"; weeks: number; about: string; items: unknown };
export type BuilderLists = { exercises: BuilderExercise[]; sessions: BuilderSession[]; groups: Group[]; templates: BuilderTemplate[] };
