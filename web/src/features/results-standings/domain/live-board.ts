// W19 (RS live board): one event's placings as they post, grouped by class and go-round, placed lines first by
// place then lines still waiting by run order. Each line keeps its posted status so Unofficial and Official show
// on the board (RS-08). Pure; the server reads rows with row security.

export type BoardLine = {
  id: string; classId: string; className: string | null; goRound: number; division: string | null; place: number | null; tie: number;
  timeText: string | null; time: number | null; score: number | null; moneyCents: number; noTime: string | null; back: string | null;
  runOrder: number | null; horse: string | null; rider: string | null; status: string; updatedAt: string;
};
export type BoardGroup = { title: string; lines: BoardLine[]; unofficial: number; lastPosted: string };

const STATUS_WORDS: Record<string, string> = { unofficial: "Unofficial", official: "Official", corrected: "Corrected" };
export const statusWord = (s: string) => STATUS_WORDS[s] ?? s;

const byPlace = (a: BoardLine, b: BoardLine) => {
  if (a.place != null && b.place != null) return a.place - b.place;
  if (a.place != null) return -1;
  if (b.place != null) return 1;
  return (a.runOrder ?? Number.MAX_SAFE_INTEGER) - (b.runOrder ?? Number.MAX_SAFE_INTEGER);
};

export function groupBoard(lines: BoardLine[]): BoardGroup[] {
  const groups = new Map<string, BoardLine[]>();
  for (const l of lines) {
    const title = [l.className ?? "Class not named", l.division, l.goRound > 1 ? `Go-round ${l.goRound}` : null].filter(Boolean).join(" · ");
    groups.set(title, [...(groups.get(title) ?? []), l]);
  }
  return [...groups.entries()]
    .map(([title, ls]) => ({
      title, lines: [...ls].sort(byPlace), unofficial: ls.filter((l) => l.status === "unofficial").length,
      lastPosted: ls.reduce((m, l) => (l.updatedAt > m ? l.updatedAt : m), ""),
    }))
    .sort((a, b) => (a.lastPosted < b.lastPosted ? 1 : a.lastPosted > b.lastPosted ? -1 : 0));
}
