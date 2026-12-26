// The shapes a filmed run has on every screen of this app. The database functions video_run_cards and video_run_get answer in these.
export const AUDIENCES = ["everyone", "followers", "team", "only_me"] as const;
export type Audience = (typeof AUDIENCES)[number];
export const isAudience = (s: string): s is Audience => (AUDIENCES as readonly string[]).includes(s);
export const AUDIENCE_WORDS: Record<Audience, { name: string; help: string }> = {
  everyone: { name: "Everyone", help: "Every member can watch it and comment." },
  followers: { name: "Followers", help: "Only people who follow you." },
  team: { name: "Horse's team", help: "Only people this horse is shared with." },
  only_me: { name: "Only me", help: "You, and coaches you invite to this run." },
};

export type RunCard = {
  run_id: string; log_id: string; mine: boolean; owner_name: string; owner_no: number | null; animal_id: string | null; horse_name: string | null;
  run_on: string; arena: string | null; arena_key: string | null; place: string | null; event_name: string | null; ground: string | null;
  pattern: string; size: string | null; tags: string[]; best_ms: number | null; video_ms: number | null; official_ms: number | null;
  splits_ms: number[] | null; audience: Audience; poster_path: string | null; video_path: string | null; is_best: boolean; created_at: string;
};
export type MarkPart = "nose" | "leg" | "hip";
export type RunMark = { part: MarkPart; spot: string; at_ms: number; plus_minus_ms: number | null; x: number | null; y: number | null; how: "found" | "hand" };
/** A point the rider or coach tapped on the picture, as a share (0 to 1) of its width and height. */
export type NPoint = { x: number; y: number };
export type TurnNumbers = {
  turn: number;
  /** How far the horse's middle was from the barrel, in feet. */
  pocket_ft?: number;
  strides?: number;
  lead?: "left" | "right";
  /** Degrees between the path into the turn and the line to the barrel. */
  entry_deg?: number;
  lean_deg?: number;
};
/** Body points a member placed on one paused picture, for the stick figure. */
export type Figure = { at_ms: number; spot: string; points: Partial<Record<FigurePoint, NPoint>> };
export const FIGURE_POINTS = ["nose", "poll", "withers", "hip", "tail", "elbow", "front_knee", "front_hoof", "stifle", "hock", "hind_hoof", "rider_head", "rider_shoulder", "rider_hip", "rider_knee", "rider_heel"] as const;
export type FigurePoint = (typeof FIGURE_POINTS)[number];
/** Extra numbers kept with a run (video_runs.numbers). */
export type RunNumbers = { turns?: TurnNumbers[]; figures?: Figure[] };

export type RunDetail = RunCard & {
  fps: number | null; with_mount: boolean; start_ms: number | null; finish_ms: number | null; plus_minus_ms: number | null;
  official_from: "saved_result" | "show_result" | "typed" | null; official_note: string | null; numbers: RunNumbers; hidden: boolean; notes: string | null;
  coach: boolean; parent: boolean; can_comment: boolean; can_voice: boolean; audience_held: boolean; best_log: string | null; following: boolean;
  marks: RunMark[]; edits: number; angles: string[];
};
export type PatternSize = { key: string; name: string; turns: [number, number][] };
export type Pattern = { key: string; name: string; turn_word: string; sizes: PatternSize[] };
export type ArenaRow = { arena_key: string; arena: string; place: string | null; runs: number; horses: number; last_on: string; patterns: string[] };
export type RecapRow = {
  animal_id: string | null; horse_name: string | null; pattern: string; runs: number; arenas: number;
  best_ms: number | null; best_log: string | null; first_ms: number | null; last_ms: number | null; logs: string[];
};
export type OfficialMatch = { from_kind: "saved_result" | "show_result"; result_id: string; official_ms: number; run_on: string; event_name: string | null; class_name: string | null; place: number | null };

/** What a screen sends to save a run (video_run_save). */
export type NewRun = {
  client_ref: string; video_path: string; poster_path?: string | null; animal?: string | null; audience?: Audience; run_on?: string; arena?: string; place?: string;
  event_name?: string; ground?: string; pattern?: string; size?: string; tags?: string[]; fps?: number | null; with_mount?: boolean; start_ms?: number; finish_ms?: number;
  video_ms?: number; plus_minus_ms?: number | null; splits?: number[] | null; marks?: RunMark[]; notes?: string; angle_of?: string | null;
};
/** Admin's live settings this app's screens need. Read on the server by videoRules(), passed down as props. */
export type VideoRules = {
  maxSeconds: number; maxMb: number; minFps: number; tagsMax: number; voiceSeconds: number; retryHours: number; reelRunsMax: number; streakFrom: number;
  speeds: number[]; tags: string[]; ground: string[]; points: { part: MarkPart; spots: string[] }[]; audience: Audience; seasonEnds: string; music: { name: string; url: string }[];
};
/** Which parts of the app are on. */
export type VideoSwitches = Record<"record" | "points17" | "scorecard" | "compare" | "voice" | "reels" | "recaps" | "streaks" | "boards" | "match" | "clips" | "aiNotes" | "askFrame" | "everyone", boolean>;
