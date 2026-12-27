// The results lookup gives the newest shows first and holds next season's rodeos already, so asking without a year can fill
// the whole list with shows that haven't run. Then this year and last year are asked too, and shows still to come are left out.
type Show = { src: string; ref: string; start_date: string | null; results?: number | null };
type Answer<T> = { ok: true; data: T[] } | { ok: false; error: string };
type Asked = { q?: string; year?: number | null };

const YEARS_BACK = [0, 1];
const MOST = 60; // rows, the most the lookup gives
const YEAR_END = 4;

const hasRun = (show: Show, today: string) => show.results !== 0 && (show.start_date === null || show.start_date <= today);

/** Shows that have run, newest first. `today` is a date like 2026-12-27. A year that couldn't be read is left out; only when
 *  none could is the answer an error. */
export async function pastShows<A extends Asked, T extends Show>(find: (asked: A & { limit: number }) => Promise<Answer<T>>, asked: A, limit: number, today: string): Promise<Answer<T>> {
  const thisYear = Number(today.slice(0, YEAR_END));
  // A name can belong to an older show: those are asked for without a year as well.
  const years = asked.year ? [asked.year] : [...YEARS_BACK.map((back) => thisYear - back), ...(asked.q ? [null] : [])];
  const answers = await Promise.all(years.map((year) => find({ ...asked, year, limit: MOST })));
  const read = answers.filter((answer) => answer.ok);
  if (!read.length) return answers[0]!;
  const shows = new Map(read.flatMap((answer) => answer.data).filter((show) => hasRun(show, today)).map((show) => [`${show.src} ${show.ref}`, show]));
  return { ok: true, data: [...shows.values()].sort((a, b) => (b.start_date ?? "").localeCompare(a.start_date ?? "")).slice(0, limit) };
}
