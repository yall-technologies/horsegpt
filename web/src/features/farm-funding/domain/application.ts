export const STATUS = { gathering: "Gathering papers", sent: "Sent", approved: "Approved", denied: "Turned down", stopped: "Stopped" } as const;
export type Status = keyof typeof STATUS;
export const STATUS_KEYS = Object.keys(STATUS) as Status[];
/** What HorseGPT can put in a packet from the member's own records. */
export const PARTS = {
  owns: "What you own and owe", year: "Money in and out, last twelve months", stock: "Your horses", land: "Your land and buildings", losses: "Your losses", loans: "Your loans", results: "Show results with your horses",
} as const;
export type PartKey = keyof typeof PARTS;
export const PART_KEYS = Object.keys(PARTS) as PartKey[];
export const isPart = (v: string): v is PartKey => v in PARTS;
export type PaperItem = { id: string; label: string; part: PartKey | null; done: boolean };
export type Application = {
  id: string; barnId: string | null; ownerId: string; programId: string | null; name: string; status: Status; dueOn: string | null; sentOn: string | null; askedCents: number | null; givenCents: number | null;
  applicant: string | null; statement: string | null; notes: string | null; parts: PartKey[]; papers: PaperItem[];
};
/** Still being put together first, the nearest date on top; finished ones after. */
export function inOrder(list: readonly Application[]): Application[] {
  const late = "9999";
  return [...list].sort((a, b) => Number(a.status !== "gathering") - Number(b.status !== "gathering") || (a.dueOn ?? late).localeCompare(b.dueOn ?? late) || a.name.localeCompare(b.name));
}
