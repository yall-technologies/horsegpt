import Link from "next/link";
import type React from "react";
import { Badge, ButtonLink, Card, EmptyState, Icon } from "@core/ui";
import { pct, roleName, shortDate, statusTag, type Line, type PageState } from "@/lib/people";
import { ownersOnRecord } from "@/lib/people-owners";
import { DisputeForm, type DisputeAt } from "./dispute-form";
import { PartyMark } from "./party-mark";
import { SectionLabel } from "./sub-page";

// The People tab (R1, R2): two lists on every page, Owners (with shares that add to 100%) and Working with.
// Anyone on a list can be a person or a business. Rows link to their manage screen for Full owners and for yourself.
export function PeopleLists({ lines, state, load, what, base, q, isHorse, dispute }: {
  lines: Line[]; state: PageState; load: "ok" | "missing" | "error"; what: string; base: string; q: string; isHorse: boolean; dispute?: DisputeAt;
}) {
  const canManage = state.my_access === "Full owner";
  const canAdd = canManage || state.my_access === "Can edit";
  if (load === "error") {
    return (
      <div role="alert" className="error-box">
        People didn&rsquo;t load. It may be a weak signal or a problem on our side. <Link href="?tab=people">Reload</Link> to try again.
      </div>
    );
  }
  const disputeForm = dispute && state.my_access && !state.frozen ? <DisputeForm at={dispute} what={what} /> : null;
  const current = lines.filter((l) => l.status === "active" || l.status === "invited");
  const owners = current.filter((l) => l.role === "owner").sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || (b.share_pct ?? 0) - (a.share_pct ?? 0));
  const others = current.filter((l) => l.role !== "owner");
  const past = lines.filter((l) => l.status === "ended");
  // The member who added the horse owns it until an owner is listed; the shares page says so too.
  const onRecord = isHorse ? ownersOnRecord({ rows: lines, state: load }, state.my_access).find((o) => o.id === "me") : undefined;
  const addHref = `${base}/new${q}`;

  if (current.length === 0 && !onRecord) {
    return (
      <div className="grid gap-4">
        {state.frozen && <FrozenBanner />}
        <EmptyState icon="profiles" title={load === "missing" ? "Shared owners aren't switched on yet" : "Nobody is listed yet"}
          body={load === "missing"
            ? <>Soon you can list every owner, trainer, rider and barn tied to {what}, each with a role. Nothing is lost in the meantime.</>
            : <>Owners, trainers, riders, the barn and the breeder show here once they say yes. {canAdd ? "Add the first one." : ""}</>}>
          {canAdd && load === "ok" && <ButtonLink href={addHref} variant="primary" icon="plus">Add someone</ButtonLink>}
          {!canAdd && load === "ok" && <p className="text-[15px] text-muted">Is this yours? <Link href={`${base}/history${q}`}>See the history</Link> or ask an owner to add you.</p>}
        </EmptyState>
        {load === "ok" && disputeForm}
      </div>
    );
  }

  const shown = owners.filter((o) => o.share_pct != null);
  const total = shown.reduce((s, o) => s + (o.share_pct ?? 0), 0);
  return (
    <div className="grid gap-5">
      {state.frozen && <FrozenBanner />}

      <section aria-labelledby="owners-h" className="grid gap-2">
        <SectionLabel id="owners-h">Owners</SectionLabel>
        <Card className="grid gap-3">
          {shown.length > 0 && (
            <div className="grid gap-1.5">
              <div aria-hidden="true" className="flex h-3 overflow-hidden rounded-full bg-soft">
                {shown.map((o, i) => (
                  <i key={o.id} className={`block h-full ${["bg-teal", "bg-gold", "bg-teal-dark/55", "bg-gold-ink/60", "bg-muted/50"][i % 5]} ${o.status === "invited" ? "opacity-60" : ""}`}
                    style={{ width: `${o.share_pct}%` }} />
                ))}
              </div>
              <p className="flex justify-between text-[14px] text-muted tabular-nums">
                <span>{pct(total)} owned</span><span>{owners.length} {owners.length === 1 ? "owner" : "owners"}</span>
              </p>
            </div>
          )}
          {owners.length === 0
            ? onRecord ? <p data-testid="on-record"><strong>{onRecord.name}</strong> <span className="num">{pct(onRecord.share ?? 0)}</span></p> : <p className="text-muted">No owners listed yet.</p>
            : <ul className="grid">{owners.map((l) => <Row key={l.id} line={l} href={canManage || l.is_me ? `${base}/${l.id}${q}` : null} showAccess={canManage} />)}</ul>}
        </Card>
      </section>

      <section aria-labelledby="with-h" className="grid gap-2">
        <SectionLabel id="with-h">{isHorse ? `Working with ${what}` : "Who works here"}</SectionLabel>
        <Card className="grid gap-3">
          {others.length === 0
            ? <p className="text-muted">No trainer, rider or barn listed yet.</p>
            : <ul className="grid">{others.map((l) => <Row key={l.id} line={l} href={canManage || l.is_me ? `${base}/${l.id}${q}` : null} showAccess={canManage} />)}</ul>}
        </Card>
      </section>

      {past.length > 0 && (
        <details className="rounded-[16px] border border-line bg-card p-3">
          <summary className="inline-flex min-h-12 cursor-pointer items-center px-1 font-semibold">Past owners and people ({past.length})</summary>
          <ul className="mt-1 grid">{past.map((l) => <Row key={l.id} line={l} href={null} showAccess={false} />)}</ul>
        </details>
      )}

      <div className="grid gap-3">
        {canAdd && !state.frozen && <ButtonLink href={addHref} variant="primary" icon="plus" className="w-full md:w-auto md:justify-self-start">Add someone</ButtonLink>}
        <ul className="flex flex-wrap gap-2" aria-label="More for owners">
          {canManage && isHorse && !state.frozen && (owners.length > 0 || onRecord) && <li><ButtonLink href={`${base}/shares${q}`} size="sm">Change owner shares</ButtonLink></li>}
          {canManage && isHorse && !state.frozen && (owners.length > 0 || onRecord) && <li><ButtonLink href={`${base}/sell${q}`} size="sm">Sell or hand over</ButtonLink></li>}
          <li><ButtonLink href={`${base}/history${q}`} size="sm" icon="clock">History</ButtonLink></li>
        </ul>
        <p className="text-[14.5px] text-muted">Only owners can add or remove owners. Everyone listed said yes before showing here; Waiting means they haven&rsquo;t answered yet.</p>
        {disputeForm}
      </div>
    </div>
  );
}

export function FrozenBanner() {
  return (
    <div role="status" className="rounded-[12px] border border-error-line bg-error-soft p-3.5">
      <p className="font-semibold">Disputed: evidence under review</p>
      <p className="text-[15px]">Two people say they own this page. Nothing can be added, removed or sold until it&rsquo;s settled. Both sides can upload proof. A court order or registry record decides it.</p>
    </div>
  );
}

function sub(l: Line) {
  if (l.status === "ended") return `${roleName(l.role)}${l.role === "owner" && l.ends_on ? ` · owned until ${shortDate(l.ends_on)}` : l.ends_on ? ` · until ${shortDate(l.ends_on)}` : ""}`;
  const bits: string[] = [];
  if (l.role === "owner") {
    bits.push(l.joint_no_split ? "Joint, no split" : l.share_pct != null ? pct(l.share_pct) : "Owner");
    if (l.is_primary) bits.push("Primary contact");
  } else {
    bits.push(roleName(l.role));
    if (l.detail) bits.push(l.detail);
    if (l.role === "breeder" && l.source === "upload") bits.push("fixed from papers");
    else if (l.ends_on) bits.push(`ends ${shortDate(l.ends_on)}`);
    else if (l.starts_on && l.status === "active" && l.role !== "breeder") bits.push(`since ${shortDate(l.starts_on, false)}`);
  }
  return bits.join(" · ");
}

function Row({ line: l, href, showAccess }: { line: Line; href: string | null; showAccess: boolean }) {
  const tag = statusTag(l);
  const tone = tag.tone === "ok" ? "teal" : tag.tone === "warn" ? "warn" : "neutral";
  const subText = `${sub(l)}${showAccess && l.status !== "ended" ? ` · ${l.access}` : ""}`;
  // On phones the status sits under the name so long business names keep room; from tablet up it sits on the right.
  const body = (nameEl: React.ReactNode) => (
    <>
      <PartyMark name={l.name} kind={l.party_kind} />
      <span className="grid min-w-0 flex-1 gap-0.5">
        {nameEl}
        <span className="text-[14px] text-muted tabular-nums long-text">{subText}</span>
        <span className="mt-0.5 sm:hidden"><Badge tone={tone}>{tag.text}</Badge></span>
      </span>
      <span className="hidden shrink-0 sm:block"><Badge tone={tone}>{tag.text}</Badge></span>
      {href && <Icon name="chevronRight" size={18} className="shrink-0 text-muted" />}
    </>
  );
  const plainName = <span className="font-semibold leading-snug text-ink long-text">{l.name}{l.is_me && <span className="font-normal text-muted"> (you)</span>}</span>;
  return (
    <li className="border-b border-line last:border-b-0">
      {href ? (
        <Link href={href} className="flex min-h-14 items-center gap-3 py-2.5 no-underline hover:bg-soft/60">
          {body(plainName)}<span className="sr-only">Manage</span>
        </Link>
      ) : (
        <div className="flex min-h-14 items-center gap-3 py-2.5">
          {body(l.slug ? <Link href={`/profiles/${l.slug}`} className="font-semibold leading-snug long-text">{l.name}</Link> : plainName)}
        </div>
      )}
    </li>
  );
}
