import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "../server/admin";
import { supabaseServer } from "@core/supabase/server";
import { decideRegistryClaim } from "@/lib/data/registry-claims";
import { CLAIM_MESSAGES, roleWord } from "@/lib/registry-claims-core";
import { Badge, Card, EmptyState, ErrorState, PageHeader } from "@core/ui";
import { Button } from "@core/ui/button";
import { LinkClaims } from "./link-claims";
import { ProducerRequests } from "./producer-requests";
import { OpenDisputes } from "./open-disputes";
import { AddressRemove } from "./address-remove";

export const metadata: Metadata = { title: "Page claims (admin)" };

type Row = { id: string; kind: "person" | "horse"; slug: string; page_name: string; role: string; claimant_name: string; member_no: number;
  proof_kind: string; proof_note: string | null; member_note: string | null; status: string; decision_note: string | null; created_at: string };
const TABS = [["pending", "Waiting"], ["approved", "Approved"], ["rejected", "Turned down"], ["all", "All"]] as const;
const MESSAGE_BOX = { ok: "rounded-[12px] border border-ok-line bg-ok-soft px-4 py-3 font-semibold", warn: "notice", bad: "error-box" } as const;
const PROOF: Record<string, string> = { phone_match: "Phone matched", email_match: "Email matched", record_match: "Records match", review: "No match" };

// Claims on horse and person pages built from public records. Matches are approved by themselves; these need a person.
export async function AdminClaims({ searchParams }: { searchParams: Promise<{ status?: string; msg?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const status = TABS.some(([k]) => k === sp.status) ? sp.status! : "pending";
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("admin_registry_claims", { p_status: status });
  const rows = (data ?? []) as Row[];
  const m = sp.msg ? CLAIM_MESSAGES[sp.msg] : undefined;
  return (
    <>
      <PageHeader title="Page claims" sub="Members claiming a horse or person page from the records. Phone, email or records matches are approved by themselves; these are the rest." />
      {m && <p role={m.tone === "ok" ? "status" : "alert"} className={`mb-4 ${MESSAGE_BOX[m.tone]}`}>{m.text}</p>}
      <OpenDisputes />
      <h2 className="mb-3">Claims</h2>
      <nav aria-label="Filter" className="mb-4 flex flex-wrap gap-2">
        {TABS.map(([k, l]) => (
          <Link key={k} href={`/admin/claims?status=${k}`} aria-current={status === k ? "page" : undefined}
            className={`inline-flex min-h-11 items-center rounded-full border px-4 font-semibold no-underline ${status === k ? "border-ink bg-ink text-white hover:text-white" : "border-line bg-card text-ink"}`}>{l}</Link>
        ))}
      </nav>
      <LinkClaims status={status} />
      <h2 className="mb-3">Claims on pages from the records</h2>
      {error ? <ErrorState title="Claims can't be read right now" body="If this keeps happening, the claims update isn't in the database yet." />
        : !rows.length ? <EmptyState icon="check" title="Nothing here" body="No claims in this list." />
        : (
          <ul className="grid gap-3">
            {rows.map((r) => (
              <li key={r.id}>
                <Card className="grid gap-2">
                  <p className="flex flex-wrap items-center gap-2">
                    <Link href={`/${r.kind}/${r.slug}`} className="font-semibold underline">{r.page_name}</Link>
                    <span className="text-muted">{r.kind === "person" ? "Person page" : "Horse page"} · {roleWord(r.role)}</span>
                    <Badge tone={r.proof_kind === "review" ? "warn" : "ok"}>{PROOF[r.proof_kind] ?? r.proof_kind}</Badge>
                    {r.status !== "pending" && <Badge>{r.status}</Badge>}
                  </p>
                  <p>Claimed by <Link href={`/members/${r.member_no}`} className="underline">{r.claimant_name}</Link> · {new Date(r.created_at).toLocaleString("en-US", { timeZone: "America/Denver" })} MT</p>
                  {r.proof_note && <p className="text-[14.5px] text-muted">{r.proof_note}</p>}
                  {r.member_note && <p className="text-[14.5px]">They wrote: &ldquo;{r.member_note}&rdquo;</p>}
                  {r.decision_note && <p className="text-[14.5px] text-muted">Decision: {r.decision_note}</p>}
                  {r.status === "pending" && (
                    <form action={decideRegistryClaim} className="grid gap-2">
                      <input type="hidden" name="kind" value={r.kind} /><input type="hidden" name="slug" value={r.slug} />
                      <input type="hidden" name="claim" value={r.id} /><input type="hidden" name="return" value="admin" />
                      <label className="grid gap-1"><span className="text-[14.5px] font-semibold">Note (sent with a no)</span>
                        <input name="note" maxLength={500} className="input min-h-11" /></label>
                      <div className="flex flex-wrap gap-2">
                        <Button type="submit" name="decision" value="approve" variant="primary" size="sm">Approve</Button>
                        <Button type="submit" name="decision" value="reject" variant="secondary" size="sm">Turn down</Button>
                      </div>
                    </form>
                  )}
                </Card>
              </li>
            ))}
          </ul>
        )}
      <div className="mt-8"><ProducerRequests /></div>
      <AddressRemove />
    </>
  );
}
