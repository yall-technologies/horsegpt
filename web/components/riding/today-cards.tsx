import Link from "next/link";
import { Badge, ButtonLink, Icon } from "@/components/ui";
import { getSettings, listGoals, logsFor } from "@/lib/data/riding";
import { goalProgress, streakWords } from "@/lib/goals";
import { barnWeather } from "@/lib/weather";
import { Bar } from "./dialog";
import { WeatherView } from "./weather";

// Today: the weather at the barn and the member's goals with streaks. Each card stands alone and fails alone.
export async function RidingToday({ today }: { today: string }) {
  const [s, g] = await Promise.all([getSettings(), listGoals()]);
  const weather = s.barn ? await barnWeather(s.barn.lat, s.barn.lon, today) : null;
  return (
    <div className="mb-6 grid gap-4 md:grid-cols-2">
      {s.state !== "missing" && <WeatherView barn={s.barn} result={weather} units={s.units} compact />}
      {g.state !== "missing" && <GoalsCard today={today} g={g} />}
    </div>
  );
}

function GoalsCard({ today, g }: { today: string; g: Awaited<ReturnType<typeof listGoals>> }) {
  const rows = g.goals.slice(0, 3).map((goal) => ({ goal, p: goalProgress(goal, logsFor(g.logs, goal.id), today) }));
  const badges = g.goals.reduce((n, goal) => n + goalProgress(goal, logsFor(g.logs, goal.id), today).badges.length, 0);
  return (
    <section aria-label="Your goals" className="grid content-start gap-3 rounded-[16px] border border-line bg-card p-4">
      <div className="flex items-center gap-2">
        <h2 className="flex-1 text-[18px]"><Link href="/goals" className="text-ink no-underline hover:underline">Goals</Link></h2>
        {badges > 0 && <Badge tone="sample"><Icon name="ribbon" size={14} />{badges} {badges === 1 ? "badge" : "badges"}</Badge>}
      </div>
      {g.state === "error" && g.goals.length === 0 ? (
        <p role="alert" className="flex items-start gap-2"><Icon name="alert" className="mt-0.5 text-error" />Goals didn&apos;t load. <Link href="/today">Try again</Link></p>
      ) : rows.length === 0 ? (
        <>
          <p className="text-muted">Set a goal like riding 5 days a week, and your streak shows here.</p>
          <ButtonLink href="/goals" size="sm" icon="plus" className="justify-self-start">Add a goal</ButtonLink>
        </>
      ) : (
        <>
          <ul className="grid gap-3">
            {rows.map(({ goal, p }) => (
              <li key={goal.id} className="grid gap-1">
                <p className="flex flex-wrap items-baseline gap-x-2"><span className="font-semibold long-text">{goal.title}</span>
                  <span className="text-[15px] text-muted">{p.current} of {p.target} {p.periodLabel}{p.met ? " · met" : ""}</span></p>
                <Bar pct={p.pct} label={`${goal.title}: ${p.current} of ${p.target}`} tone={p.met ? "ok" : "teal"} />
                {p.streak > 0 && <p className="text-[14.5px] text-muted">Streak: {streakWords(p.streak, goal.period)}</p>}
              </li>
            ))}
          </ul>
          <Link href="/goals" className="text-[15px]">{g.goals.length > 3 ? `See all ${g.goals.length} goals` : "Log progress"}</Link>
        </>
      )}
    </section>
  );
}
