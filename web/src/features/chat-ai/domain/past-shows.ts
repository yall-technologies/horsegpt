// The results lookup gives the newest shows first and holds shows that haven't run yet, so asking without a year can fill the
// whole list with those. It also files a pro rodeo under its season: one in November 2026 is in 2027. So next year, this year
// and last year are asked, and shows still to come are left out.
type Show = { src: string; ref: string; start_date: string | null; results?: number | null };
type Answer<T> = { ok: true; data: T[] } | { ok: false; error: string };
type Past<T> = { ok: true; data: T[]; mayMiss: boolean } | { ok: false; error: string };
type Asked = { q?: string; year?: number | null };

const YEARS = [1, 0, -1];
const MOST = 60; // rows, the most the lookup gives
const YEAR_END = 4;

export const MAY_MISS_NOTE = "The list was full of shows that haven't run yet, so the newest rodeos may be missing here. Say so, and ask for a state or the show's name to look again.";

const isAhead = (show: Show, today: string) => show.start_date !== null && show.start_date > today;
const dateOf = (show: Show) => show.start_date ?? "";

/** Shows that have run, newest first. `today` is a date like 2026-12-27. A year that couldn't be read is left out; only when
 *  none could is the answer an error. `mayMiss` is true when a list was cut off before it came to the shows that have run. */
export async function pastShows<A extends Asked, T extends Show>(find: (asked: A & { limit: number }) => Promise<Answer<T>>, asked: A, limit: number, today: string): Promise<Past<T>> {
  const thisYear = Number(today.slice(0, YEAR_END));
  const isThisYear = asked.year === thisYear;
  // A name can belong to an older show: those are asked for without a year as well.
  const years = asked.year ? [asked.year, ...(isThisYear ? [thisYear + 1] : [])] : [...YEARS.map((more) => thisYear + more), ...(asked.q ? [null] : [])];
  const answers = await Promise.all(years.map(async (year) => ({ year, answer: await find({ ...asked, year, limit: MOST }) })));
  const shows = new Map<string, T>();
  let isRead = false, mayMiss = false;
  for (const { year, answer } of answers) {
    if (!answer.ok) continue;
    isRead = true;
    if (year !== null && answer.data.length >= MOST && answer.data.every((show) => isAhead(show, today))) mayMiss = true;
    // A show filed under next year counts only when its date says it has run.
    const isNext = year === thisYear + 1;
    for (const show of answer.data)
      if (show.results !== 0 && !isAhead(show, today) && !(isNext && show.start_date === null) && !(isNext && isThisYear && !dateOf(show).startsWith(String(thisYear)))) shows.set(`${show.src} ${show.ref}`, show);
  }
  const first = answers[0]!.answer;
  if (!isRead && !first.ok) return first;
  return { ok: true, data: [...shows.values()].sort((a, b) => dateOf(b).localeCompare(dateOf(a))).slice(0, limit), mayMiss };
}
