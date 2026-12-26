import type { Metadata } from "next";
import { getTz } from "@core/config/tz";
import { addDays, dayTitle, isYmd, todayIn } from "@/lib/care-dates";
import { Part } from "@core/desk/bits";
import { ButtonLink } from "@core/ui/button";
import { dayStops, openVisits, proBoard } from "../data/today";
import { proHorses, proPeople } from "../data/horses";
import { stopView } from "../domain/stops";
import { AddStop } from "./add-stop";
import { DayNumbers } from "./day-numbers";
import { DayStops } from "./day-stops";
import { DueList } from "./due-list";
import { OpenVisits } from "./open-visits";
import { ProFrame, type ProQuery } from "./pro-frame";

export const proDeskMetadata: Metadata = { title: "ProDesk" };

/** Today in the office: the numbers, the day's stops in order, and the horses that are due. */
export async function ProDeskPage({ searchParams }: ProQuery) {
  const query = await searchParams;
  return (
    <ProFrame asked={query.page} tab="today" title="ProDesk" sub="Your day, your horses and your visit records." path="/pro">
      {async ({ page, member }) => {
        const today = todayIn(await getTz()), day = isYmd(query.day) ? query.day : today, to = (d: string) => `/pro?page=${page.id}&day=${d}`;
        const [board, stops, horses, due, people, open] = await Promise.all([proBoard(page.id, day), dayStops(page.id, day), proHorses(page.id), proHorses(page.id, true), proPeople(page.id), openVisits(page.id)]);
        const views = stops.rows.map((s) => stopView(s, horses.rows, people));
        const booked = new Set(stops.rows.flatMap((s) => s.horse_ids));
        return (
          <>
            {board ? <DayNumbers board={board} page={page.id} /> : <p role="alert" className="error-box">Your numbers didn&rsquo;t load. Reload the page to try again.</p>}
            <Part id="day" title={day === today ? `Today, ${dayTitle(day)}` : dayTitle(day)}>
              <nav aria-label="Change day" className="flex flex-wrap gap-2">
                <ButtonLink size="sm" href={to(addDays(day, -1))} icon="chevronLeft">Day before</ButtonLink>
                {day !== today && <ButtonLink size="sm" href={to(today)}>Today</ButtonLink>}
                <ButtonLink size="sm" href={to(addDays(day, 1))}>Day after</ButtonLink>
              </nav>
              {stops.state === "ok" ? <DayStops stops={views} page={page.id} day={day} member={member} /> : <p role="alert" className="error-box">This day didn&rsquo;t load. Reload the page to try again.</p>}
              <AddStop page={page.id} day={day} horses={horses.rows} people={people} stop={stops.rows.find((s) => s.id === query.stop)} />
              <ButtonLink href={`/pro/visit?page=${page.id}&day=${day}`} icon="pencil" className="justify-self-start">Write a visit</ButtonLink>
            </Part>
            <DueList page={page.id} day={day} today={today} state={due.state} horses={due.rows.filter((h) => !booked.has(h.id))} />
            <OpenVisits page={page.id} state={open.state} visits={open.rows} horses={horses.rows} />
          </>
        );
      }}
    </ProFrame>
  );
}
