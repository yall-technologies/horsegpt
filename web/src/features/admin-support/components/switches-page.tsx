import type { Metadata } from "next";
import { PageHeader } from "@core/ui";
import { listSwitches } from "../services/list-switches";
import { SwitchForm } from "./switch-form";

export const switchesMetadata: Metadata = { title: "Switches" };

/** Admin Switches: every on/off switch the app reads, flipped here with a reason instead of by a code change. */
export async function SwitchesPage() {
  const { rows, error } = await listSwitches();
  return (
    <>
      <PageHeader title="Switches" sub="Turn parts of the app on or off. A change works right away and is saved in the audit log." />
      {error && <p role="alert" className="error-box">{error}</p>}
      {!error && rows.length === 0 && <p className="text-[15px] text-muted">No switches yet.</p>}
      <ul className="grid gap-4">
        {rows.map((r) => <li key={r.key} className="rounded-[12px] border border-line p-4"><SwitchForm row={r} /></li>)}
      </ul>
    </>
  );
}
