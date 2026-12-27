import type { Metadata } from "next";
import Link from "next/link";
import { MEAL, wordOf } from "../config/limits";
import { answersFor } from "../services/answers-for";
import type { House } from "../services/load-house";
import { loadChores } from "../services/load-chores";
import { loadDates } from "../services/load-dates";
import { loadMeals } from "../services/load-meals";
import { NotLoaded } from "./bits";
import { ChoreRow } from "./chore-row";
import { DateRow, DriveRow, RideRow } from "./date-rows";
import { homeHref, HouseShell, type HomeProps } from "./house-shell";

export const homeMetadata: Metadata = { title: "Homestead" };
const More = ({ href, children }: { href: string; children: string }) => <Link href={href} className="inline-flex min-h-12 items-center justify-self-start font-semibold underline">{children}</Link>;

async function Week({ h }: { h: House }) {
  const [d, c, m, may] = await Promise.all([loadDates(h, true), loadChores(h), loadMeals(h), answersFor(h)]);
  const chores = c.chores.filter((x) => x.due_on <= h.today && (h.adult || x.person_id === null || x.person_id === h.self?.id)), tonight = m.meals.filter((x) => x.on_date === h.today);
  return (
    <>
      {(d.failed || c.failed || m.failed) && <NotLoaded />}
      <section className="grid gap-3" aria-labelledby="chores"><h2 id="chores">Chores to do now</h2>
        {chores.length === 0 ? <p className="text-muted">No chores are waiting.</p> : <ul className="grid gap-3">{chores.map((x) => <ChoreRow key={x.id} c={x} h={h} checks={x.person_id ? may.has(x.person_id) : h.adult} />)}</ul>}
        <More href={homeHref(h, "/chores")}>All chores</More>
      </section>
      <section className="grid gap-3" aria-labelledby="eat"><h2 id="eat">On the table today</h2>
        {tonight.length === 0 ? <p className="text-muted">Nothing planned today.</p> : <ul className="grid gap-1">{tonight.map((x) => <li key={x.id}><span className="text-muted">{wordOf(MEAL, x.meal)}</span> <span className="font-semibold long-text">{x.dish}</span></li>)}</ul>}
        <More href={homeHref(h, "/meals")}>Plan the week</More>
      </section>
      <section className="grid gap-3" aria-labelledby="coming"><h2 id="coming">Coming up</h2>
        {d.dates.length + d.rides.length + d.drives.length === 0 ? <p className="text-muted"><span>Nothing is due in this many days:</span> <span>{d.days}</span></p> : (
          <ul className="grid gap-3">{d.rides.map((x) => <RideRow key={x.id} r={x} h={h} />)}{d.drives.map((x) => <DriveRow key={x.ride_id} d={x} h={h} />)}{d.dates.map((x) => <DateRow key={x.id} d={x} h={h} />)}</ul>
        )}
        <More href={homeHref(h, "/dates")}>All dates and rides</More>
      </section>
    </>
  );
}
export const HomePage = ({ searchParams }: HomeProps) => <HouseShell searchParams={searchParams} tab="home">{async (h) => <Week h={h} />}</HouseShell>;
