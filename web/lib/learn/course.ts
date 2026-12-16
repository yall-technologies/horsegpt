// Course progress: what's done, where to pick up, and whether the course is finished.

export type LessonLite = { id: string; position: number };
export type ProgressLite = { lessonId: string; openedAt: string; doneAt: string | null };
export type CourseProgress = {
  done: number; total: number; percent: number; complete: boolean; completedAt: string | null;
  /** The lesson to open next: the last one opened if it isn't done, else the first one not done, else the first. */
  resume: LessonLite | null; started: boolean;
};

export function courseProgress(lessons: LessonLite[], progress: ProgressLite[]): CourseProgress {
  const ordered = [...lessons].sort((a, b) => a.position - b.position);
  const ids = new Set(ordered.map((l) => l.id));
  const mine = progress.filter((p) => ids.has(p.lessonId));
  const doneSet = new Set(mine.filter((p) => p.doneAt).map((p) => p.lessonId));
  const total = ordered.length;
  const done = ordered.filter((l) => doneSet.has(l.id)).length;
  const complete = total > 0 && done === total;
  const completedAt = complete ? mine.map((p) => p.doneAt!).filter(Boolean).sort().at(-1) ?? null : null;
  const lastOpened = [...mine].sort((a, b) => b.openedAt.localeCompare(a.openedAt))[0];
  const lastLesson = lastOpened ? ordered.find((l) => l.id === lastOpened.lessonId) : undefined;
  let resume: LessonLite | null = null;
  if (lastLesson && !doneSet.has(lastLesson.id)) resume = lastLesson;
  else resume = ordered.find((l) => !doneSet.has(l.id) && (!lastLesson || l.position > lastLesson.position))
    ?? ordered.find((l) => !doneSet.has(l.id)) ?? ordered[0] ?? null;
  return { done, total, percent: total ? Math.round((done / total) * 100) : 0, complete, completedAt, resume, started: mine.length > 0 };
}

/** Plain words for a quiz score. */
export function scoreWords(score: number, total: number): string {
  if (total <= 0) return "";
  const pct = score / total;
  if (pct === 1) return "Perfect score.";
  if (pct >= 0.8) return "Great work.";
  if (pct >= 0.6) return "Good start. Read the explanations and try again.";
  return "Keep going. Read the explanations, then try again.";
}

/** Best try first, then newest. */
export function bestAttempt<T extends { score: number; total: number; createdAt: string }>(list: T[]): T | null {
  return [...list].sort((a, b) => b.score / b.total - a.score / a.total || b.createdAt.localeCompare(a.createdAt))[0] ?? null;
}
