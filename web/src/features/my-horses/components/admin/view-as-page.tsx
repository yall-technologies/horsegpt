import type { Metadata } from "next";
import { supabaseServer } from "@core/supabase/server";
import { Card, EmptyState, ErrorState } from "@core/ui";
import { levelLabel } from "../../domain/access-words";
import { NOTE_TEXT, REF_TEXT } from "../../domain/text-limits";
import { MyHorsesAdminShell } from "./admin-shell";

export const viewAsAdminMetadata: Metadata = { title: "View as (admin)" };
const REASON_MIN = 5;
type Horse = { animal_id: string; name: string; barn_name: string | null; breed: string | null; sex: string | null; foal_year: number | null; level: string; people: number; changes: number };

// /admin/my-horses/view-as: one member's horses as they see them, read only. A reason is required and every look is
// written to the audit log with who looked and why. Nothing here can change a horse.
export async function ViewAsAdminPage({ searchParams }: { searchParams: Promise<{ who?: string; reason?: string }> }) {
  const q = await searchParams;
  const who = (q.who ?? "").trim().slice(0, REF_TEXT);
  const reason = (q.reason ?? "").trim().slice(0, NOTE_TEXT);
  const sb = await supabaseServer();
  let body = null;
  if (who && reason.length < REASON_MIN) body = <p role="alert" className="error-box">Write why you need to look (at least {REASON_MIN} letters).</p>;
  else if (who) {
    const found = await sb.rpc("shares_holder_find", { p_words: who });
    const member = ((found.data ?? []) as { kind: string; id: string; name: string }[]).find((h) => h.kind === "member");
    if (!member) body = <EmptyState icon="search" title="No member with that handle" body="Check the @handle and try again." />;
    else {
      const { data, error } = await sb.rpc("admin_view_as_horses", { p_member: member.id, p_reason: reason });
      const rows = (data ?? []) as Horse[];
      body = error ? <ErrorState title="That didn't load" body="Reload the page to try again." />
        : rows.length === 0 ? <EmptyState icon="horse" title={`${member.name} has no horses`} body="They don't own or help with any horse yet." />
        : (
          <section aria-labelledby="va-h" className="grid gap-2">
            <h2 id="va-h">{member.name}&apos;s horses ({rows.length})</h2>
            <ul className="grid gap-2 sm:grid-cols-2">
              {rows.map((h) => (
                <li key={h.animal_id}><Card className="grid gap-1">
                  <p className="font-semibold">{h.name}{h.barn_name ? ` (${h.barn_name})` : ""}</p>
                  <p className="text-[15px] text-muted">{[h.breed, h.sex, h.foal_year].filter(Boolean).join(" · ") || "No details yet"}</p>
                  <p className="text-[15px]">They can: {levelLabel(h.level)} · {h.people} people · {h.changes} changes</p>
                </Card></li>
              ))}
            </ul>
          </section>
        );
    }
  }
  return (
    <MyHorsesAdminShell here="/admin/my-horses/view-as" title="View as" sub="See one member's horses as they do. Read only, and every look is logged with your reason." note={{}}>
      <form method="get" className="grid gap-3 sm:grid-cols-[1fr_2fr_auto] sm:items-end">
        <div className="grid gap-1"><label htmlFor="va-who" className="font-semibold">Member @handle</label><input id="va-who" name="who" required defaultValue={who} maxLength={REF_TEXT} className="input min-h-12" /></div>
        <div className="grid gap-1"><label htmlFor="va-why" className="font-semibold">Why you need to look</label><input id="va-why" name="reason" required minLength={REASON_MIN} defaultValue={reason} maxLength={NOTE_TEXT} className="input min-h-12" /></div>
        <button type="submit" className="btn btn-primary min-h-12">Look</button>
      </form>
      {body}
    </MyHorsesAdminShell>
  );
}
