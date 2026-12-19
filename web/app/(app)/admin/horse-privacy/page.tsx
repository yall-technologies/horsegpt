import type { Metadata } from "next";
import { requireAdmin } from "@/lib/data/admin";
import { fieldGroups } from "@/lib/data/horse-privacy";
import { AUDIENCES, audienceLabel } from "@/lib/horse-privacy";
import { Card, EmptyState, ErrorState, PageHeader } from "@/components/ui";
import { NotOnYet, day } from "@/components/admin/bits";
import { ReasonForm } from "@/components/admin/reason-form";
import { setFieldDefaultAction } from "./actions";

export const metadata: Metadata = { title: "Horse privacy (admin)" };

// Default "who can see" for each kind of horse detail. An owner's own pick on Edit horse always wins.
export default async function HorsePrivacy() {
  await requireAdmin();
  const res = await fieldGroups();
  return (
    <>
      <PageHeader title="Horse privacy" sub="The starting setting for horses whose owner hasn't picked. Owners change their own horses on Edit horse. Every change here goes in the audit log." />
      {res.state === "error" ? <ErrorState title="Settings didn't load" body="Reload the page to try again." />
        : res.state === "missing" ? <NotOnYet what="Horse privacy settings" />
        : res.rows.length === 0 ? <EmptyState icon="lock" title="No settings yet" body="They appear here once the database change is applied." />
        : (
          <ul className="grid gap-3">
            {res.rows.map((g) => (
              <li key={g.key}>
                <Card className="grid gap-3">
                  <div className="grid gap-1">
                    <h2 className="text-[17px]">{g.label}</h2>
                    <p className="text-[15px] text-muted">Now: <strong>{audienceLabel(g.default_audience)}</strong> · changed <span className="tabular-nums">{day(g.updated_at)}</span></p>
                  </div>
                  <ReasonForm action={setFieldDefaultAction} hidden={{ group_key: g.key }} idPrefix={`def-${g.key}`}
                    buttons={[{ value: "save", label: "Save default" }]}>
                    <div className="field">
                      <label htmlFor={`def-${g.key}-aud`}>Default</label>
                      <select id={`def-${g.key}-aud`} name="audience" defaultValue={g.default_audience} className="input min-h-14 md:min-h-12">
                        {AUDIENCES.map((a) => <option key={a.value} value={a.value}>{a.label}: {a.hint}</option>)}
                      </select>
                    </div>
                  </ReasonForm>
                </Card>
              </li>
            ))}
          </ul>
        )}
    </>
  );
}
