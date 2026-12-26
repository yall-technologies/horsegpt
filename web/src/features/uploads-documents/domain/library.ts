// The papers library: the views, what a file's state is called, and what the screens get for each file.
export const VIEWS = ["all", "check", "expiring", "missing", "shared", "trash"] as const;
export type View = (typeof VIEWS)[number];
export const asView = (v: string | undefined): View => VIEWS.find((x) => x === v) ?? "all";

export type LibraryPaper = {
  id: string; batch_id: string | null; name: string; file_name: string | null; mime_type: string; size_bytes: number; kind: string; kind_label: string | null;
  status: "queued" | "reading" | "needs_review" | "needs_retake" | "saved" | "failed" | "undone"; animal_id: string | null; animal_name: string | null;
  visibility: "private" | "team" | "members"; ends_on: string | null; pinned: boolean; retake_tip: string | null; lines_waiting: number; shares: number;
  mine: boolean; owner_name: string | null; created_at: string; undone_at: string | null;
};
export type MissingPaper = { animal_id: string; animal_name: string; kind: string; kind_label: string; ended_on: string | null };
export type PaperShare = {
  id: string; member_id: string | null; member_name: string | null; label: string | null; is_link: boolean; expires_at: string;
  open_count: number; last_opened_at: string | null; created_at: string;
};
export type PaperKind = { code: string; label: string };

/** The one word on each row. A read paper with nothing left to check is simply filed. */
export type PaperState = "waiting" | "check" | "retake" | "failed" | "filed" | "trash";
export function stateOf(p: Pick<LibraryPaper, "status" | "lines_waiting">): PaperState {
  if (p.status === "undone") return "trash";
  if (p.status === "queued" || p.status === "reading") return "waiting";
  if (p.status === "needs_retake") return "retake";
  if (p.status === "failed") return "failed";
  return p.status === "needs_review" && p.lines_waiting > 0 ? "check" : "filed";
}

export type EndState = "ended" | "soon" | "fine";
export function endState(endsOn: string | null, today: string, soonBy: string): EndState | null {
  if (!endsOn) return null;
  return endsOn < today ? "ended" : endsOn <= soonBy ? "soon" : "fine";
}

/** What the browser can show on the page itself. Anything else gets an Open button. */
export type Preview = "image" | "pdf" | "video" | null;
export function previewOf(mime: string): Preview {
  if (/^image\/(jpeg|png|webp)$/.test(mime)) return "image";
  return mime === "application/pdf" ? "pdf" : mime.startsWith("video/") ? "video" : null;
}

const BYTES_PER_GB = 1024 ** 3;
const PERCENT = 100;
export function roomUsed(bytes: number, limitGb: number | null): { percent: number; full: boolean } | null {
  if (!limitGb) return null;
  const percent = Math.min(PERCENT, Math.ceil((bytes / (limitGb * BYTES_PER_GB)) * PERCENT));
  return { percent, full: bytes >= limitGb * BYTES_PER_GB };
}

/** Plain words for the reasons the database gives. */
export type PaperProblem = "cantShare" | "trash" | "limit" | "room" | "busy" | "notReady" | "noForm" | "gone" | "failed";
const PROBLEMS: readonly (readonly [RegExp, PaperProblem])[] = [
  [/HG_CANT_SHARE/, "cantShare"], [/HG_IN_TRASH/, "trash"], [/HG_(SHARE|REREAD|UPLOAD)_LIMIT/, "limit"], [/HG_NO_ROOM/, "room"],
  [/HG_BUSY/, "busy"], [/HG_NOT_READY/, "notReady"], [/HG_BAD_KIND/, "noForm"], [/HG_NOT_(OWNER|FOUND)/, "gone"],
];
export const problemIn = (message: string | undefined): PaperProblem => PROBLEMS.find(([re]) => re.test(message ?? ""))?.[1] ?? "failed";
