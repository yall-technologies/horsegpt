import type { Metadata } from "next";
import { EmptyState, ErrorState, PageHeader } from "@core/ui";
import { requireStudioAdmin } from "../server/require-studio-admin";
import {
  listRulebookChanges, listRulebookLinks, listRulebookOrgs, listRulebookRules, listRulebookSettings,
} from "../server/read-rulebook";
import { decideLinkAction } from "../services/decide-link-action";
import { decideOrgAction } from "../services/decide-org-action";
import { reviewChangeAction } from "../services/review-change-action";
import { setRulebookSettingAction } from "../services/set-rulebook-setting-action";
import { StudioReasonForm } from "./studio-reason-form";

export const rulebookMetadata: Metadata = { title: "Rulebook" };

export async function RulebookPage() {
  await requireStudioAdmin();
  const [orgs, links, changes, settings, rules] = await Promise.all([
    listRulebookOrgs(), listRulebookLinks(), listRulebookChanges(), listRulebookSettings(), listRulebookRules(),
  ]);
  const suggestedOrgs = orgs.rows.filter((o) => o.status === "suggested");
  const suggestedLinks = links.rows.filter((l) => l.status === "suggested" || l.status === "auto");
  const openChanges = changes.rows.filter((c) => !c.reviewed_at);
  const missing = [orgs, links, changes, settings, rules].some((r) => r.state === "missing");
  const failed = [orgs, links, changes, settings, rules].find((r) => r.state === "error");
  return (
    <>
      <PageHeader title="Rulebook" sub="Review suggested organizations and links, watch the rule change feed, and edit the scores and weekly check interval." />
      {failed ? <ErrorState title="Rulebook didn't load" body="Reload the page to try again." />
        : missing ? <EmptyState icon="clock" title="Rulebook isn't switched on yet" body="The held change file adds the rulebook tables." />
        : (
          <div className="grid gap-8">
            <section>
              <h2 className="text-[19px] font-semibold">Associations and producers</h2>
              <ul className="mt-3 grid gap-2" data-testid="rulebook-orgs">
                {orgs.rows.filter((o) => o.status === "confirmed").map((o) => (
                  <li key={o.id} className="rounded-[12px] border border-line p-3">
                    <p className="font-semibold">{o.abbrev ? `${o.abbrev} · ` : ""}{o.name}</p>
                    <p className="text-[14px] text-muted">{o.kind} · {o.status}</p>
                  </li>
                ))}
              </ul>
            </section>
            <section>
              <h2 className="text-[19px] font-semibold">Suggested organizations</h2>
              {suggestedOrgs.length === 0
                ? <p className="mt-2 text-muted">No suggested organizations waiting.</p>
                : (
                  <ul className="mt-3 grid gap-4" data-testid="rulebook-suggested-orgs">
                    {suggestedOrgs.map((o) => (
                      <li key={o.id} className="rounded-[12px] border border-line p-4">
                        <p className="font-semibold">{o.name}</p>
                        <p className="text-[14px] text-muted">{o.kind} · {o.origin}</p>
                        <div className="mt-3 grid gap-3 sm:grid-cols-2">
                          <StudioReasonForm action={decideOrgAction} hidden={{ id: o.id, status: "confirmed", kind: o.kind }} submit="Confirm" />
                          <StudioReasonForm action={decideOrgAction} hidden={{ id: o.id, status: "rejected", kind: o.kind }} submit="Reject" />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
            </section>
            <section>
              <h2 className="text-[19px] font-semibold">Suggested links</h2>
              {suggestedLinks.length === 0
                ? <p className="mt-2 text-muted">No suggested links waiting.</p>
                : (
                  <ul className="mt-3 grid gap-4" data-testid="rulebook-suggested-links">
                    {suggestedLinks.map((l) => (
                      <li key={l.id} className="rounded-[12px] border border-line p-4">
                        <p className="font-semibold">{l.subject_name} {l.rel.replaceAll("_", " ")} {l.object_name}</p>
                        <p className="text-[14px] text-muted">{l.subject_kind} · score {l.score} · {l.method}</p>
                        <div className="mt-3 grid gap-3 sm:grid-cols-2">
                          <StudioReasonForm action={decideLinkAction} hidden={{ id: l.id, status: "confirmed" }} submit="Confirm link" />
                          <StudioReasonForm action={decideLinkAction} hidden={{ id: l.id, status: "rejected" }} submit="Reject link" />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
            </section>
            <section>
              <h2 className="text-[19px] font-semibold">Rule change feed</h2>
              {openChanges.length === 0
                ? <p className="mt-2 text-muted">No rule changes waiting.</p>
                : (
                  <ul className="mt-3 grid gap-4" data-testid="rulebook-changes">
                    {openChanges.map((c) => (
                      <li key={c.id} className="rounded-[12px] border border-line p-4">
                        <p className="font-semibold">{c.kind}</p>
                        <p className="mt-1">{c.detail}</p>
                        {c.url ? <p className="mt-1 text-[14px] text-muted">{c.url}</p> : null}
                        <div className="mt-3">
                          <StudioReasonForm action={reviewChangeAction} hidden={{ id: c.id }} submit="Mark reviewed" />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
            </section>
            <section>
              <h2 className="text-[19px] font-semibold">Typed rule lines</h2>
              <ul className="mt-3 grid gap-2" data-testid="rulebook-rules">
                {rules.rows.map((r) => (
                  <li key={r.id} className="rounded-[12px] border border-line p-3">
                    <p className="font-semibold">{r.title}</p>
                    <p className="text-[14px] text-muted">{r.rule_kind} · {r.season_label ?? "no season"} · v{r.version}{r.amount_text ? ` · ${r.amount_text}` : ""}</p>
                  </li>
                ))}
              </ul>
            </section>
            <section>
              <h2 className="text-[19px] font-semibold">Settings</h2>
              <ul className="mt-3 grid gap-4" data-testid="rulebook-settings">
                {settings.rows.map((s) => (
                  <li key={s.id} className="rounded-[12px] border border-line p-4">
                    <p className="font-semibold">{s.key} · {s.value}</p>
                    <p className="mt-1 text-[15px] text-muted">{s.note}</p>
                    <div className="mt-3">
                      <StudioReasonForm action={setRulebookSettingAction} hidden={{ key: s.key }} submit="Save setting">
                        <div className="field">
                          <label htmlFor={`setting-${s.key}`}>New value</label>
                          <input id={`setting-${s.key}`} name="value" className="input" defaultValue={s.value} required maxLength={200} />
                        </div>
                      </StudioReasonForm>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
    </>
  );
}
