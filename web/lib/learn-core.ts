// Learn: shared words and pure helpers for courses, lessons, quizzes, the glossary, patterns, videos and voice notes.
// Safe in client and server code, and unit tested in tests/unit/learn-core.test.mjs (no imports on purpose).

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v);

// Topics shared by courses, videos and glossary words (the database checks the same list).
export const TOPICS = [
  ["barrel", "Barrel racing"], ["roping", "Roping"], ["reining", "Reining"], ["cutting", "Cutting"],
  ["dressage", "Dressage"], ["jumping", "Jumping and eventing"], ["racing", "Racing"], ["breeding", "Breeding and pedigrees"],
  ["health", "Health"], ["care", "Daily care"], ["tack", "Tack"], ["colors", "Colors and markings"],
  ["showing", "Showing"], ["safety", "Safety"], ["general", "General"],
] as const;
export type Topic = (typeof TOPICS)[number][0];
export const isTopic = (v: unknown): v is Topic => TOPICS.some(([k]) => k === v);
export const topicLabel = (v: string | null | undefined) => TOPICS.find(([k]) => k === v)?.[1] ?? "General";

export const LEVELS = [["beginner", "Beginner"], ["intermediate", "Intermediate"], ["advanced", "Advanced"]] as const;
export type Level = (typeof LEVELS)[number][0];
export const isLevel = (v: unknown): v is Level => LEVELS.some(([k]) => k === v);
export const levelLabel = (v: string | null | undefined) => LEVELS.find(([k]) => k === v)?.[1] ?? "Beginner";

// Pattern disciplines (the database checks the same list).
export const DISCIPLINES = [
  ["barrel", "Barrel racing"], ["pole_bending", "Pole bending"], ["reining", "Reining"], ["dressage", "Dressage"],
  ["horsemanship", "Horsemanship"], ["showmanship", "Showmanship"], ["equitation", "Equitation"], ["trail", "Trail"],
  ["western_riding", "Western riding"], ["ranch_riding", "Ranch riding"], ["jumping", "Jumping"], ["eventing", "Eventing"],
  ["other", "Other"],
] as const;
export type Discipline = (typeof DISCIPLINES)[number][0];
export const isDiscipline = (v: unknown): v is Discipline => DISCIPLINES.some(([k]) => k === v);
export const disciplineLabel = (v: string | null | undefined) => DISCIPLINES.find(([k]) => k === v)?.[1] ?? "Other";

// Organizations that publish official tests and patterns. We only ever link to their own sites;
// official test text is never copied into HorseGPT.
export const ORGS = [
  { code: "USDF", name: "US Dressage Federation", url: "https://www.usdf.org/" },
  { code: "USEF", name: "US Equestrian", url: "https://www.usef.org/" },
  { code: "FEI", name: "FEI (international)", url: "https://www.fei.org/" },
  { code: "NRHA", name: "National Reining Horse Association", url: "https://nrha.com/" },
  { code: "AQHA", name: "American Quarter Horse Association", url: "https://www.aqha.com/" },
  { code: "APHA", name: "American Paint Horse Association", url: "https://apha.com/" },
  { code: "NBHA", name: "National Barrel Horse Association", url: "https://www.nbha.com/" },
  { code: "WPRA", name: "Women's Professional Rodeo Association", url: "https://www.wpra.com/" },
  { code: "NHSRA", name: "National High School Rodeo Association", url: "https://nhsra.com/" },
  { code: "4-H", name: "4-H", url: "https://4-h.org/" },
  { code: "Pony Club", name: "US Pony Clubs", url: "https://www.ponyclub.org/" },
] as const;
export const orgByCode = (code: string | null | undefined) => ORGS.find((o) => o.code === code) ?? null;

export const LIMITS = {
  title: 120, summary: 400, lessonBody: 12000, lessonTitle: 120, notes: 2000, about: 600,
  step: 300, steps: 60, prompt: 300, choice: 160, choicesMin: 2, choicesMax: 5, explanation: 400, voiceTitle: 120, voiceSeconds: 600,
} as const;

// ---------- slugs and links ----------
export function slugify(s: string, fallback = "item"): string {
  const base = s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/g, "");
  return base.length >= 3 ? base : base ? `${base}-${fallback}` : fallback;
}
export const courseHref = (slug: string) => `/learn/courses/${encodeURIComponent(slug)}`;
export const lessonHref = (course: string, lesson: string) => `/learn/courses/${encodeURIComponent(course)}/${encodeURIComponent(lesson)}`;

// ---------- video links (YouTube and Vimeo only; embedded without tracking cookies) ----------
export type VideoRef = { provider: "youtube" | "vimeo"; key: string };
const YT_ID = /^[A-Za-z0-9_-]{11}$/;
const VIMEO_ID = /^[0-9]{6,12}$/;

export function parseVideoUrl(input: string): VideoRef | null {
  let u: URL;
  try { u = new URL(input.trim()); } catch { return null; }
  if (u.protocol !== "https:") return null;
  const host = u.hostname.replace(/^(www|m)\./, "");
  const parts = u.pathname.split("/").filter(Boolean);
  if (host === "youtu.be") return YT_ID.test(parts[0] ?? "") ? { provider: "youtube", key: (parts[0] ?? "") } : null;
  if (host === "youtube.com" || host === "youtube-nocookie.com" || host === "music.youtube.com") {
    const v = u.searchParams.get("v");
    if (parts[0] === "watch" && v && YT_ID.test(v)) return { provider: "youtube", key: v };
    if (["embed", "shorts", "live", "v"].includes(parts[0] ?? "") && YT_ID.test(parts[1] ?? "")) return { provider: "youtube", key: (parts[1] ?? "") };
    return null;
  }
  if (host === "vimeo.com") {
    const id = parts.find((p) => VIMEO_ID.test(p));
    return id ? { provider: "vimeo", key: id } : null;
  }
  if (host === "player.vimeo.com" && parts[0] === "video" && VIMEO_ID.test(parts[1] ?? "")) return { provider: "vimeo", key: (parts[1] ?? "") };
  return null;
}
export function validVideoKey(provider: string, key: string): boolean {
  return provider === "youtube" ? YT_ID.test(key) : provider === "vimeo" ? VIMEO_ID.test(key) : false;
}
export function embedUrl(v: VideoRef): string {
  return v.provider === "youtube"
    ? `https://www.youtube-nocookie.com/embed/${v.key}?rel=0`
    : `https://player.vimeo.com/video/${v.key}?dnt=1`;
}
export function watchUrl(v: VideoRef): string {
  return v.provider === "youtube" ? `https://www.youtube.com/watch?v=${v.key}` : `https://vimeo.com/${v.key}`;
}
export const providerLabel = (p: string) => (p === "youtube" ? "YouTube" : p === "vimeo" ? "Vimeo" : "Uploaded video");

// ---------- read aloud ----------
// Lesson text is simple Markdown. Turn it into plain sentences for the browser's own speech voice.
export function plainText(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+(.*)$/gm, "$1.")
    .replace(/^\s*(?:[-*+]|\d+[.)])\s+(.*)$/gm, "$1.")
    .replace(/[*_`>~|]/g, "")
    .replace(/\.\.+/g, ".")
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, " ")
    .trim();
}

// Browsers stop long utterances part way, so speak in short pieces (whole sentences where possible).
export function speechChunks(text: string, max = 220): string[] {
  const sentences = text.replace(/\s+/g, " ").trim().match(/[^.!?]+[.!?]+["')\]]*|[^.!?]+$/g) ?? [];
  const out: string[] = [];
  let cur = "";
  for (const raw of sentences) {
    const s = raw.trim();
    if (!s) continue;
    if (s.length > max) {
      if (cur) { out.push(cur); cur = ""; }
      const words = s.split(" ");
      let piece = "";
      for (const w of words) {
        if ((piece + " " + w).trim().length > max && piece) { out.push(piece); piece = w; } else piece = (piece + " " + w).trim();
      }
      if (piece) out.push(piece);
      continue;
    }
    if ((cur + " " + s).trim().length > max && cur) { out.push(cur); cur = s; } else cur = (cur + " " + s).trim();
  }
  if (cur) out.push(cur);
  return out;
}

// ---------- progress and scores ----------
export function progress(done: number, total: number) {
  const d = Math.max(0, Math.min(done, total));
  const pct = total > 0 ? Math.round((d / total) * 100) : 0;
  const label = total === 0 ? "No lessons yet" : d === total ? `All ${total} lessons done` : `${d} of ${total} lesson${total === 1 ? "" : "s"} done`;
  return { done: d, total, pct, label, finished: total > 0 && d === total };
}

export function scoreWords(score: number, total: number) {
  const pct = total > 0 ? Math.round((score / total) * 100) : 0;
  const line = `${score} of ${total} right`;
  const note = total === 0 ? "" : score === total ? "Perfect score." : pct >= 80 ? "Great work." : pct >= 50 ? "Good start. Read the lessons again and retry." : "Keep going. Read the lessons and try again.";
  return { pct, line, note };
}

// The answers from a quiz form ("q1" = "2", ...) as a list in question order; -1 = skipped.
export function answersFromForm(get: (name: string) => unknown, count: number): number[] {
  return Array.from({ length: count }, (_, i) => {
    const v = get(`q${i + 1}`);
    const n = typeof v === "string" && /^\d{1,2}$/.test(v) ? Number(v) : -1;
    return n >= 0 && n < LIMITS.choicesMax ? n : -1;
  });
}

// The lesson to open next: the first not done, else the first.
export function nextLesson<T extends { done: boolean }>(lessons: T[]): T | null {
  return lessons.find((l) => !l.done) ?? lessons[0] ?? null;
}

// ---------- glossary ----------
export const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
export function letterOf(term: string): string {
  const c = term.trim().charAt(0).toUpperCase();
  return /[A-Z]/.test(c) ? c : "#";
}
export function groupByLetter<T extends { term: string }>(terms: T[]): [string, T[]][] {
  const map = new Map<string, T[]>();
  for (const t of [...terms].sort((a, b) => a.term.localeCompare(b.term, "en", { sensitivity: "base" }))) {
    const l = letterOf(t.term);
    map.set(l, [...(map.get(l) ?? []), t]);
  }
  return [...map.entries()].sort(([a], [b]) => (a === "#" ? 1 : b === "#" ? -1 : a.localeCompare(b)));
}
export function cleanQuery(q: unknown): string {
  return typeof q === "string" ? q.replace(/[%_\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60) : "";
}

// ---------- pattern steps ----------
// One step per line. Leading "1.", "2)", "-" or "Step 3:" are removed; blank lines are skipped.
export function parseSteps(text: string): { steps: string[]; error: string | null } {
  const steps = text.split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:step\s*\d+\s*[:.)-]?|\d+\s*[.):-]|[-*•])\s*/i, "").trim())
    .filter(Boolean);
  if (steps.length === 0) return { steps, error: "Write at least one step, one per line." };
  if (steps.length > LIMITS.steps) return { steps, error: `A pattern can have up to ${LIMITS.steps} steps.` };
  const long = steps.findIndex((s) => s.length > LIMITS.step);
  if (long >= 0) return { steps, error: `Step ${long + 1} is too long. Keep each step under ${LIMITS.step} characters.` };
  return { steps, error: null };
}

// ---------- files ----------
export const LEARN_BUCKET = "learn-media";
export const FILE_KINDS = {
  audio: { types: ["audio/mpeg", "audio/mp4", "audio/x-m4a", "audio/aac", "audio/webm", "audio/ogg", "audio/wav", "audio/x-wav"], max: 50 * 1024 * 1024, label: "audio" },
  video: { types: ["video/mp4", "video/quicktime", "video/webm"], max: 200 * 1024 * 1024, label: "video" },
  doc: { types: ["application/pdf", "image/jpeg", "image/png", "image/webp"], max: 20 * 1024 * 1024, label: "PDF or picture" },
} as const;
export type FileKind = keyof typeof FILE_KINDS;
// A plain-words problem with a picked file, or null when it is fine.
export function fileProblem(kind: FileKind, file: { type: string; size: number }): string | null {
  const k = FILE_KINDS[kind];
  const type = (file.type.split(";")[0] ?? "").trim().toLowerCase();
  if (!(k.types as readonly string[]).includes(type)) return `That file isn't ${kind === "doc" ? "a PDF or picture" : `an ${k.label} file`} we can use.`;
  if (file.size > k.max) return `That file is too big. The most is ${Math.round(k.max / 1024 / 1024)} MB.`;
  if (file.size === 0) return "That file is empty.";
  return null;
}
export function safeFileName(name: string): string {
  const clean = name.normalize("NFKD").replace(/[^\w.-]+/g, "_").replace(/_+/g, "_").replace(/^[._]+/, "");
  return (clean || "file").slice(-80);
}
// Files live in the member's own folder: <user id>/<area>/<random>-<name>. The database checks the first part.
export function learnPath(userId: string, area: "audio" | "video" | "pattern" | "voice", name: string, rand: string): string {
  return `${userId}/${area}/${rand}-${safeFileName(name)}`;
}
export function ownsPath(userId: string, path: string): boolean {
  return isUuid(userId) && path.startsWith(`${userId}/`) && !path.includes("..") && path.length <= 300;
}

export function formatSeconds(total: number): string {
  const s = Math.max(0, Math.round(total));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export const STATUS_WORDS: Record<string, string> = {
  draft: "Only you (and your farm team, if shared)",
  submitted: "Waiting for a HorseGPT editor to check it",
  published: "Everyone on HorseGPT",
};

// The seeded HorseGPT horse-words quiz (migration 20261217030000).
export const GLOSSARY_QUIZ_ID = "a1e40000-0000-4000-8100-000000000007";

// "usdf.org" from a link, for "Open the official page on usdf.org".
export function sourceDomainSafe(href: string): string {
  try { return new URL(href).hostname.replace(/^www\./, ""); } catch { return "the official site"; }
}
