import type { Health } from "../data/care";

/** A filled health form, read only. */
export function HealthView({ health }: { health: Health }) {
  const rows: [string, string | null][] = [
    ["Call first", health.call_first], ["Call next", health.call_next], ["Allergies", health.allergies], ["Medicines", health.medicines],
    ["Health conditions", health.conditions], ["Doctor", health.doctor], ["Medical care if nobody can be reached", health.care_ok ? "Yes" : "Not agreed"],
  ];
  return (
    <dl className="grid gap-2">
      {rows.map(([label, value]) => <div key={label}><dt className="font-semibold">{label}</dt><dd className="whitespace-pre-wrap long-text">{value ?? "Nothing written"}</dd></div>)}
    </dl>
  );
}
