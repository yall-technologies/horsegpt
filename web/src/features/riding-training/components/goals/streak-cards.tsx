import { Card } from "@core/ui/card";
import type { Level } from "../../domain/level";
import { bestRestStreak, restLine, restStreak, weekStreak, type LogLite } from "../../domain/streaks";

const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

/** Streaks that allow rest days, the rule in one line, and the level when points are on. */
export function StreakCards({ logs, today, restDays, level = null }: { logs: LogLite[]; today: string; restDays: number; level?: Level | null }) {
  const cards: [string, string][] = [
    ["Current streak", days(restStreak(logs, today, restDays))],
    ["Weeks in a row", String(weekStreak(logs, today))],
    ["Longest streak", days(bestRestStreak(logs, today, restDays))],
  ];
  return (
    <div className="mb-5 grid gap-2">
      <div className="grid gap-3 sm:grid-cols-3">
        {cards.map(([title, value]) => <Card key={title}><p className="text-[14px] font-semibold text-muted">{title}</p><p className="num text-[26px] font-bold">{value}</p></Card>)}
      </div>
      <p className="text-[15px] text-muted">{restLine(restDays)}</p>
      {level && (
        <Card><p className="text-[14px] font-semibold text-muted">Level</p><p className="text-[22px] font-bold">{level.label}</p>
          <p className="text-[15px] text-muted">{level.points} points{level.next ? ` · ${level.next.toGo} more to ${level.next.label}` : ""}</p></Card>
      )}
    </div>
  );
}
