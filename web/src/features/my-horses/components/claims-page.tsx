import type { Metadata } from "next";
import Link from "next/link";
import { CLAIM_FIELDS, CLAIM_STATUS, isOpenClaim } from "@/lib/community-core";
import { myClaims, myReputation, mySubmissions, type Claim, type Submission } from "@/lib/data/community";
import { Badge } from "@core/ui/badge";
import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon, type IconName } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { Tabs } from "@core/ui/tabs";
import { TrustChip } from "@features/uploads-documents";
import { ClaimTracker } from "@/components/community/claim-tracker";
import { RepCard } from "@/components/community/rep-card";
import { UNPROVEN_TRUST } from "../config/limits";

export const claimsMetadata: Metadata = { title: "My claims" };

const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const fieldLabel = (k: string) => CLAIM_FIELDS.find((f) => f.key === k)?.label ?? k;

// The member's reports of wrong records and the results they added, each with where it stands, plus their trust.
export async function ClaimsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab: t } = await searchParams;
  const tab = t === "added" ? "added" : "claims";
  const [claims, subs, rep] = await Promise.all([myClaims(), mySubmissions(), myReputation()]);
  const open = claims.rows.filter((c) => isOpenClaim(c.status)).length;
  return (
    <div className="mx-auto grid max-w-[1000px] gap-5">
      <PageHeader title="My claims" sub="Records you reported as wrong and results you added, and where each one stands."
        action={<ButtonLink href="/add-results" variant="primary" icon="plus" size="sm">Add results</ButtonLink>} />
      <div className="grid gap-5 md:grid-cols-[1fr_320px] md:items-start">
        <div className="min-w-0">
          <Tabs label="My claims sections" current={tab} items={[
            { key: "claims", label: `Reports${claims.rows.length ? ` (${claims.rows.length})` : ""}`, href: "/claims" },
            { key: "added", label: `Added results${subs.rows.length ? ` (${subs.rows.length})` : ""}`, href: "/claims?tab=added" },
          ]} />
          {tab === "claims" ? <ClaimList claims={claims.rows} state={claims.state} open={open} /> : <AddedList subs={subs.rows} state={subs.state} />}
        </div>
        <RepCard rep={{ ...rep.rep, openClaims: Math.max(rep.rep.openClaims, open) }} notBuilt={rep.state === "missing"} />
      </div>
    </div>
  );
}

function ClaimList({ claims, state, open }: { claims: Claim[]; state: string; open: number }) {
  if (state === "error") return <ErrorState title="Your claims can't be read right now" body="Nothing is lost. Try again in a minute." />;
  if (!claims.length) {
    return (
      <EmptyState icon="flag" title="No reports yet"
        body={<>When a result, sire or dam is wrong, press <strong>This is wrong</strong> next to it. Your report and its progress show up here.</>}
        action={{ label: "See your results", href: "/results" }} />
    );
  }
  return (
    <>
      <p className="mb-3 text-[15px] text-muted">{open} open · {claims.length - open} closed</p>
      <ul className="grid gap-3">
        {claims.map((c) => (
          <li key={c.id} className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
            <div className="flex flex-col items-start gap-2 md:flex-row">
              <div className="min-w-0 md:flex-1">
                <p className="font-semibold long-text">{c.target_label}</p>
                <p className="text-[15px] text-muted">Filed {day(c.created_at)}</p>
              </div>
              <Badge tone={CLAIM_STATUS[c.status].tone}>{CLAIM_STATUS[c.status].label}</Badge>
            </div>
            <p className="text-[16px]">
              <span className="font-semibold">{fieldLabel(c.field)}: </span>
              {c.field === "not_real" ? "reported as not real" : <><span className="num">{c.current_value ?? "not listed"}</span> <span className="text-muted">should be</span> <strong className="num">{c.proposed_value}</strong></>}
            </p>
            <ClaimTracker status={c.status} expectedBy={c.expected_by} />
            <Link href={`/claims/${c.id}`} className="inline-flex min-h-12 items-center font-semibold">See details<span className="sr-only"> for {c.target_label}</span></Link>
          </li>
        ))}
      </ul>
    </>
  );
}

const METHOD: Record<Submission["method"], { label: string; icon: IconName }> = {
  photo: { label: "Photo", icon: "camera" }, pdf: { label: "PDF", icon: "file" }, csv: { label: "Spreadsheet", icon: "doc" }, typed: { label: "Typed in", icon: "pencil" },
};

function AddedList({ subs, state }: { subs: Submission[]; state: string }) {
  if (state === "error") return <ErrorState title="Your added results can't be read right now" body="Nothing is lost. Try again in a minute." />;
  if (!subs.length) {
    return <EmptyState icon="ribbon" title="No results added yet" body="Missing a run? Add it from a photo of the posted results, a PDF or the producer's spreadsheet." action={{ label: "Add results", href: "/add-results" }} />;
  }
  return (
    <ul className="grid gap-3">
      {subs.map((s) => (
        <li key={s.id} className="grid gap-2 rounded-[16px] border border-line bg-card p-4 md:p-5">
          <div className="flex flex-wrap items-start gap-2">
            <Icon name={METHOD[s.method].icon} className="mt-0.5 text-muted" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold long-text">{s.event_name ?? s.file_name ?? "Results"}</p>
              <p className="text-[15px] text-muted">{METHOD[s.method].label}{s.file_name ? ` · ${s.file_name}` : ""} · added {day(s.created_at)}</p>
            </div>
            <TrustChip level={s.trust_level} />
          </div>
          <p className="text-[15.5px] num">
            {s.rows_count} {s.rows_count === 1 ? "result" : "results"}: {s.official_count} official, {s.pending_count} pending{s.disputed_count ? `, ${s.disputed_count} disputed: evidence under review` : ""}.
          </p>
          {s.pending_count > 0 && s.official_on && <p className="text-[15px]">Pending ones become official {day(s.official_on)} unless someone disputes them.</p>}
          {s.trust_level === UNPROVEN_TRUST && <p className="text-[15px]">These have no proof yet, so they don&apos;t count in leaderboards or sire numbers. <Link href="/add-results?how=photo">Add a photo of the posted results</Link> to change that.</p>}
          {s.upload_id && <Link href={`/uploads/${s.upload_id}`} className="inline-flex min-h-12 items-center font-semibold">See the upload</Link>}
        </li>
      ))}
    </ul>
  );
}
