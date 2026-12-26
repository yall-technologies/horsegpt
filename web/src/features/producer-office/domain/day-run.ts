// One run or one judge's score on its way from the scorer to the server.
export type RunInput = { entry: string; time: number | null; timeText: string | null; code: string | null; score: number | null; clientUuid: string; judge?: number };
export type RunSaved = { clientUuid: string; ok: boolean; message?: string; resultId?: string };

/** What a newer save replaces: the run itself, or one judge's score of it. */
export const runKey = (r: { entry: string; judge?: number }) => `${r.entry}:${r.judge ?? 0}`;

export type Saved = { time: number | null; code: string | null; score: number | null };
export type Local = Saved & { state: "sending" | "queued" | "saved" | "error"; message?: string };
export type ScoreRun = { entryId: string; draw: number; back: string | null; rider: string; horse: string; dragBefore: boolean; saved: Saved | null; judgeScores: Record<number, number> };
