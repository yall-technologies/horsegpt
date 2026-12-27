import type { OfficialAnswer } from "../domain/official-alerts";

const WeatherGov = () => <a href="https://www.weather.gov">weather.gov</a>;

/** The weather service's own warnings. Null means we couldn't check; anything left out of the list is said, never dropped quietly. */
export function OfficialAlerts({ answer }: { answer: OfficialAnswer | null }) {
  if (!answer) return <p role="alert" className="rounded-[12px] border border-gold-line bg-gold-soft px-3 py-2">We couldn&rsquo;t check for official weather warnings just now. Look at <WeatherGov /> before you go out or haul.</p>;
  if (!answer.alerts.length) return null;
  return (
    <div className="grid gap-2">
      <ul aria-label="Official weather warnings" className="grid gap-2">
        {answer.alerts.map((a) => (
          <li key={a.id} className={`rounded-[12px] border p-3 ${a.severe ? "border-error bg-error-soft" : "border-gold-line bg-gold-soft"}`}>
            <p className="font-semibold">{a.event}</p>
            <p className="long-text text-[15px]">{a.headline}</p>
            {a.what && <details><summary className="min-h-11 cursor-pointer content-center font-semibold">What to do</summary><p className="long-text whitespace-pre-line text-[15px]">{a.what}</p></details>}
            {a.cut && <p className="text-[15px]">This warning is longer than we show. Read all of it on <WeatherGov />.</p>}
          </li>
        ))}
      </ul>
      {answer.more > 0 && <p className="font-semibold">More warnings are in effect here than these. See them all on <WeatherGov /> (+{answer.more}).</p>}
    </div>
  );
}
