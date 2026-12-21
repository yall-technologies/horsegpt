import type { Metadata } from "next";
import { EmptyState, ErrorState, PageHeader } from "@core/ui";
import { requireStudioAdmin } from "../server/require-studio-admin";
import { listKillSwitchStepups, listViewAsSessions } from "../server/read-lane5";

export const viewAsMetadata: Metadata = { title: "Blurred View-As" };

export async function ViewAsPage() {
  await requireStudioAdmin();
  const [sessions, stepups] = await Promise.all([listViewAsSessions(), listKillSwitchStepups()]);
  return (
    <>
      <PageHeader title="Blurred View-As" sub="Live blurred member sessions and hardware-key kill-switch step-up log." />
      <h2 className="mt-4 font-semibold">Active and recent sessions</h2>
      {sessions.state === "error"
        ? <ErrorState title="View-As sessions didn't load" body="Reload the page to try again." />
        : sessions.rows.length === 0
          ? <EmptyState icon="clock" title="No View-As sessions" body="Support blurred view-as sessions appear here." />
          : (
            <ul className="mt-2 grid gap-2">
              {sessions.rows.map((s) => (
                <li key={s.id} className="rounded-[12px] border border-line p-3">
                  {s.member_user_id} · {s.blurred ? "Blurred" : "Unblurred"} · {s.status}
                </li>
              ))}
            </ul>
          )}
      <h2 className="mt-6 font-semibold">Hardware-key step-ups</h2>
      {stepups.state === "error"
        ? <ErrorState title="Kill-switch step-ups didn't load" body="Reload the page to try again." />
        : stepups.rows.length === 0
          ? <p className="mt-2 text-[15px] text-muted">No kill-switch step-ups recorded.</p>
          : (
            <ul className="mt-2 grid gap-2">
              {stepups.rows.map((k) => (
                <li key={k.id} className="rounded-[12px] border border-line p-3">
                  {k.control_key} · {k.hardware_ok ? "Hardware OK" : "Pending key"} · {k.status}
                </li>
              ))}
            </ul>
          )}
    </>
  );
}
