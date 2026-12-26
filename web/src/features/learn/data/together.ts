import "server-only";
import { cache } from "react";
import { ask, askOne } from "./call";

// Reading what people share: a course's extras and numbers, reviews, programs, teachers, live lessons, paths, assigned courses, the parent's view, reports, search.
export type CourseMore = {
  teacher_id: string | null; following: boolean; stars: number | null; reviews: number; learners: number;
  assigned: { barn: string; due_on: string | null; note: string | null }[] | null;
};
export type Review = { id: string; stars: number; body: string; reply: string | null; mine: boolean; author_name: string; can_reply: boolean; created_at: string };
/** A line of a program. day 0 is Monday. A routine also has the gait, speed, arena letter and a spot (x and y, 0 to 100) on the arena drawing. */
export type ProgramItem = { day: number; minutes: number; exercise: string; note?: string; gait?: string; speed?: string; letter?: string; x?: number; y?: number };
export type Program = { id: string; kind: "routine" | "conditioning"; title: string; about: string; weeks: number; line_count: number; items: ProgramItem[] | null; locked: boolean };
export type Handout = { id: string; title: string; file_path: string };
export type CourseStats = {
  started: number; finished: number; certificates: number; quiz_tries: number; quiz_percent: number | null; stars: number | null; reviews: number; sales: number;
  lessons: { id: string; title: string; opened: number; done: number }[]; questions: { id: string; prompt: string; right_percent: number | null }[];
};
export type TeacherCourse = { id: string; slug: string; title: string; summary: string; topic: string; level: string; lessons: number; stars: number | null; reviews: number };
export type Teacher = {
  id: string; name: string; mine: boolean; following: boolean; followers: number; courses: TeacherCourse[];
  credentials: { kind: string; title: string; issuer: string; hours: number | null; earned_on: string; expires_on: string | null }[];
};
export type Live = {
  id: string; title: string; about: string; starts_at: string; minutes: number; seats: number | null; taken: number; seated: boolean; mine: boolean; teacher_id: string; teacher_name: string;
  course_slug: string | null; course_title: string | null; locked: boolean; join_url: string | null; replay_provider: "youtube" | "vimeo" | null; replay_key: string | null; cancelled: boolean; over: boolean;
};
export type PathCourse = { id: string; slug: string; title: string; level: string; topic: string; lessons: number; done: number };
export type LearnPath = { id: string; title: string; about: string; shared: boolean; mine: boolean; author_name: string; courses: PathCourse[] };
export type AssignTeam = { barn_id: string; name: string; people: { id: string; name: string }[] };
export type Assignment = {
  id: string; barn_id: string; barn_name: string; course_slug: string; course_title: string; user_id: string; person: string; mine: boolean; can_manage: boolean;
  due_on: string | null; note: string | null; lessons: number; done: number; late: boolean;
};
export type FamilyRow = {
  user_id: string; name: string; streak: number;
  courses: { title: string; slug: string; done: number; lessons: number; last: string }[]; quizzes: { title: string; score: number; total: number; at: string }[];
  talk: { lesson: string; link: string; body: string; at: string; answers: { name: string; body: string }[] }[];
  live: { id: string; title: string; starts_at: string; teacher: string }[]; assigned: { title: string; barn: string; due_on: string | null; note: string | null }[];
};
export type OpenReport = { id: string; kind: string; reason: string; note: string | null; what: string | null; by_name: string | null; link: string | null; reports: number; created_at: string };
export type Found = {
  kind: "course" | "lesson" | "program" | "pattern" | "video" | "cards" | "path" | "word" | "how_to"; title: string; about: string; link: string; topic: string | null;
};

export const courseMore = cache((course: string) => askOne<CourseMore>("learn_course_more", { p_course: course }));
export const courseReviews = (course: string) => ask<Review>("learn_reviews_list", { p_course: course });
export const coursePrograms = (course: string) => ask<Program>("learn_programs_list", { p_course: course });
export const courseStats = (course: string) => askOne<CourseStats>("learn_course_stats", { p_course: course });
export const lessonHandouts = (lesson: string) => ask<Handout>("learn_handouts_list", { p_lesson: lesson });
export const teacher = (id: string) => askOne<Teacher>("learn_teacher_get", { p_id: id });
export const liveLessons = (o: { course?: string; teacher?: string } = {}) => ask<Live>("learn_live_list", { p_course: o.course ?? null, p_teacher: o.teacher ?? null, p_id: null });
export const liveLesson = (id: string) => askOne<Live>("learn_live_list", { p_course: null, p_teacher: null, p_id: id });
export const paths = () => ask<LearnPath>("learn_paths_list", { p_id: null });
export const path = (id: string) => askOne<LearnPath>("learn_paths_list", { p_id: id });
export const assignTeams = () => ask<AssignTeam>("learn_assign_teams");
export const assignments = (barn: string | null = null) => ask<Assignment>("learn_assignments_list", { p_barn: barn });
export const family = () => ask<FamilyRow>("learn_family");
export const openReports = () => ask<OpenReport>("learn_reports_open");
export const searchLearn = (q: string) => ask<Found>("learn_search", { p_q: q });
