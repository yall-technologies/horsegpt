import { getComeBack } from "../services/get-come-back";
import { backOn, dayWords, shareWords } from "../domain/come-back-words";
import { DataTable, Section, StatTile, day, num, td } from "./bits";

/** Who comes back after joining, and who has a first horse. */
export async function ComeBack() {
  const r = await getComeBack();
  if (!r) return <Section id="come-back" title="Who comes back"><p role="alert" className="error-box">These numbers didn&rsquo;t load. Reload the page to try again.</p></Section>;
  const horse = (early: boolean, n: number) => r.by_horse.find((h) => h.early_horse === early && h.day === n) ?? { could: 0, later: 0 };
  return (
    <Section id="come-back" title="Who comes back"
      sub={r.counted_since ? `Counted since ${day(r.counted_since)}. Admins and test accounts are left out. Counts only: it never says who.` : "Counting starts when the first member opens the app."}>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Opened the app today" n={r.active.today} state="ok" sub={`${num(r.active.week)} in 7 days, ${num(r.active.month)} in 30 days.`} />
        <StatTile label="Have a first horse" n={shareWords(r.with_horse, r.members)} state="ok" sub="Added or claimed, of all members." />
        {r.days.map((n) => {
          const b = backOn(r.all, n);
          return <StatTile key={n} label={dayWords(n)} n={shareWords(b.later, b.could)} state="ok" sub={`Came back that day or later. On that exact day: ${num(b.on_day)}.`} />;
        })}
      </div>
      <DataTable caption="Does a horse in the first two days bring people back?" head={["Members", ...r.days.map(dayWords)]}>
        {[true, false].map((early) => (
          <tr key={String(early)}>
            <td className={td}>{early ? "Had a horse by the day after joining" : "Did not"}</td>
            {r.days.map((n) => <td key={n} className={td}>{shareWords(horse(early, n).later, horse(early, n).could)}</td>)}
          </tr>
        ))}
      </DataTable>
      {r.weeks.length > 0 && (
        <DataTable caption="New members by week" head={["Week of", "Joined", "Have a horse", ...r.days.map(dayWords)]}>
          {r.weeks.map((w) => (
            <tr key={w.week}>
              <td className={td}>{day(w.week)}</td><td className={td}>{num(w.joined)}</td><td className={td}>{num(w.with_horse)}</td>
              {r.days.map((n) => <td key={n} className={td}>{shareWords(backOn(w.back, n).later, backOn(w.back, n).could)}</td>)}
            </tr>
          ))}
        </DataTable>
      )}
    </Section>
  );
}
