import type { OfficialAlert } from "../domain/official-alerts";

export function OfficialAlerts({ alerts }: { alerts: OfficialAlert[] | null }) {
  if (!alerts) return <p role="alert" className="rounded-[12px] border border-gold-line bg-gold-soft px-3 py-2">We couldn&rsquo;t check for official weather warnings just now. Look at <a href="https://www.weather.gov">weather.gov</a> before you go out or haul.</p>;
  if (!alerts.length) return null;
  return (
    <ul aria-label="Official weather warnings" className="grid gap-2">
      {alerts.map((a) => (
        <li key={a.id} className={`rounded-[12px] border p-3 ${a.severe ? "border-error bg-error-soft" : "border-gold-line bg-gold-soft"}`}>
          <p className="font-semibold">{a.event}</p>
          <p className="long-text text-[15px]">{a.headline}</p>
          {a.what && <details><summary className="min-h-11 cursor-pointer content-center font-semibold">What to do</summary><p className="long-text whitespace-pre-line text-[15px]">{a.what}</p></details>}
        </li>
      ))}
    </ul>
  );
}
