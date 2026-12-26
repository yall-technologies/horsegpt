// The words and the sorting for the suggestion board, member side and staff side.
export const SUGGESTION_STATUSES = [
  ["heard", "Heard"], ["planned", "Planned"], ["building", "Being built"], ["shipped", "Done"], ["not_now", "Not now"],
] as const;
export type SuggestionStatus = (typeof SUGGESTION_STATUSES)[number][0];
export const isSuggestionStatus = (s: string): s is SuggestionStatus => SUGGESTION_STATUSES.some(([k]) => k === s);
export const statusWord = (s: string) => SUGGESTION_STATUSES.find(([k]) => k === s)?.[1] ?? "Heard";

export const SUGGESTION_MIN = 3;
export const SUGGESTION_MAX = 500;
/** The most the database hands back in one read. */
export const BOARD_MAX = 300;

export type BoardRow = {
  id: string; area: string; body: string; author_name: string | null; mine: boolean; status: string; answer: string | null;
  score: number; voters: number; my_vote: number; repeats: number; created_at: string;
};

// The keys are the address (?show=). "shipped" is what the "It's built" note links to.
export const BOARD_VIEWS = [["top", "Top"], ["new", "New"], ["planned", "Planned"], ["shipped", "Done"], ["mine", "Mine"]] as const;
export type BoardView = (typeof BOARD_VIEWS)[number][0];
export const boardView = (s: string | undefined): BoardView => BOARD_VIEWS.find(([k]) => k === s)?.[0] ?? "top";

/** The rows for one view. They arrive best voted first. */
export function rowsForView(rows: BoardRow[], view: BoardView): BoardRow[] {
  if (view === "new") return [...rows].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  if (view === "planned") return rows.filter((r) => r.status === "planned" || r.status === "building");
  if (view === "shipped") return rows.filter((r) => r.status === "shipped");
  if (view === "mine") return rows.filter((r) => r.mine);
  return rows;
}
