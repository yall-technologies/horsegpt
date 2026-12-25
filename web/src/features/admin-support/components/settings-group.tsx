import { SettingForm } from "./setting-form";
import type { SettingRow } from "../domain/setting-row";

/** One group of settings, closed until it is tapped, so the list of groups fits on a phone. */
export function SettingsGroup({ title, rows }: { title: string; rows: SettingRow[] }) {
  const id = title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return (
    <details className="mb-3 rounded-[12px] border border-line">
      <summary className="min-h-[44px] cursor-pointer px-4 py-3">
        <h2 id={id} className="inline">{title}</h2> <span className="text-[15px] text-muted">({rows.length})</span>
      </summary>
      <ul aria-labelledby={id} className="grid gap-4 p-4 pt-0">
        {rows.map((r) => <li key={r.key} className="rounded-[12px] border border-line p-4"><SettingForm row={r} /></li>)}
      </ul>
    </details>
  );
}
