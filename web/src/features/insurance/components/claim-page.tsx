import { notFound } from "next/navigation";
import { getTz } from "@core/config/tz";
import { isUuid } from "@core/forms/read";
import { liveNumbers } from "@core/policy/live";
import { readLiveFlag } from "@core/policy/live-flag";
import { ErrorState } from "@core/ui/error-state";
import { ActButton, PrintArea } from "@features/money";
import { horseNames } from "@features/money/server";
import { PrintButton } from "@/components/riding/print-button";
import { longDate, todayIn, ymdIn } from "@/lib/care-dates";
import { claimDropAction } from "../actions/claim-drop-action";
import { bookOfPolicy } from "../data/book-of";
import { coverChoices } from "../data/choices";
import { claimPolicyId, packetOf, packetPicks } from "../data/claim";
import { policiesOfBook } from "../data/policies";
import { nameOf } from "../domain/policy";
import { amount, Fact } from "./facts";
import { ClaimBadge } from "./claim-badge";
import { ClaimSheet } from "./claim-form";
import { CoverFrame } from "./cover-frame";
import { CoverGate } from "./cover-gate";
import { PacketForm } from "./packet-form";
import { PacketLink } from "./packet-link";
import { PacketSheet } from "./packet-sheet";

const LOST = <ErrorState title="This claim didn't load." body="It may be a weak signal. Reload the page to try again." />;

async function OneClaim({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const policyId = isUuid(id) ? await claimPolicyId(id) : null;
  const got = policyId ? await bookOfPolicy(policyId) : null;
  if (!policyId || !got) notFound();
  const back = { href: `/insurance/${policyId}`, label: "The policy" };
  const { state, policies: [policy] } = await policiesOfBook(got.book, policyId);
  if (state !== "ok") return <CoverFrame title="Claim" back={back}>{LOST}</CoverFrame>;
  const claim = policy?.claims.find((c) => c.id === id);
  if (!policy || !claim) notFound();
  const { insurance_packet_back_days: backDays } = await liveNumbers(["insurance_packet_back_days"] as const);
  const [packet, { picks, failed }, names, { kinds }, links, tz] = await Promise.all([
    packetOf(id), packetPicks(got.book, policy.horseId, claim.day, backDays), horseNames(got.book), coverChoices(), readLiveFlag("insurance_packet_links"), getTz(),
  ]);
  const kind = nameOf(kinds, policy.kind), about = `${policy.company || kind} ${longDate(claim.day)}`;
  // Something already in the packet stays tickable, also when it is older than the list reaches.
  const all = [...picks, ...packet.items.filter((i) => !picks.some((p) => p.ref === i.ref))];
  return (
    <CoverFrame title="Claim" back={back} sub={<ClaimBadge status={claim.status} />} action={<span className="no-print"><PrintButton /></span>}>
      <PrintArea>
        {packet.failed ? LOST : (
          <section aria-label="Claim packet" className="grid gap-4 rounded-[16px] border border-line bg-card p-4">
            <h2 className="text-[19px]">Claim packet</h2>
            <PacketSheet items={packet.items} empty={<p className="text-muted">No records in it yet. Tick what the insurer needs below.</p>}
              facts={{ company: policy.company, number: policy.number, kind, horse: policy.horseId ? names.get(policy.horseId) ?? null : null, day: claim.day, what: claim.what, claimNo: claim.number, askedCents: claim.askedCents, note: packet.note }} />
          </section>
        )}
      </PrintArea>
      <div className="no-print grid gap-6">
        <dl><Fact label="They paid">{amount(claim.paidCents)}</Fact></dl>
        <div className="flex flex-wrap items-start gap-2">
          <ClaimSheet policyId={policyId} claim={claim} today={todayIn(tz)} about={about} />
          <ActButton action={claimDropAction} fields={{ id }} label="Remove claim" sure="Tap again to remove it and its packet" about={about} next={back.href} />
        </div>
        {!packet.failed && (
          <section aria-label="What goes in the packet" className="grid gap-3">
            <h2 className="text-[19px]">What goes in the packet</h2>
            {failed && <p role="alert">Some records didn&apos;t load. Reload the page before you save.</p>}
            <PacketForm key={packet.items.map((i) => i.ref).join()} claimId={id} picks={all} chosen={packet.items.map((i) => `${i.kind}:${i.ref}`)} note={packet.note} />
          </section>
        )}
      </div>
      {links && packet.items.length > 0 && <PacketLink claimId={id} ends={packet.link && longDate(ymdIn(packet.link.endsAt, tz))} opened={packet.link?.opened ?? false} />}
    </CoverFrame>
  );
}

export function ClaimPage({ params }: { params: Promise<{ id: string }> }) {
  return <CoverGate>{() => <OneClaim params={params} />}</CoverGate>;
}
