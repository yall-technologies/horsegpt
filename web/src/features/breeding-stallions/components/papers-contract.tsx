import "server-only";
import { getTz } from "@core/config/tz";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { PrintStyles } from "@/components/tools/print-styles";
import { PrintButton } from "@/components/riding/print-button";
import { Disclosure } from "@/components/breeding/bits";
import { daysBetween, todayIn, ymdIn } from "@/lib/care-dates";
import { getBreeding } from "@/lib/data/breeding";
import { CONTRACT_DAYS_START, isLate, isLiveContract } from "../domain/contract-words";
import { appSettings } from "@/lib/breeding/settings";
import { loadContracts } from "../services/load-contracts";
import { mySide } from "../services/my-side";
import { signBlock } from "../services/sign-block";
import { noteOk } from "../services/note-ok";
import { BackToBooking } from "./papers-back";
import { ContractClose } from "./papers-contract-close";
import { ContractSend } from "./papers-contract-send";
import { ContractSheet } from "./papers-contract-sheet";
import { ContractSign } from "./papers-contract-sign";
import { ParentSigns } from "./papers-parent-signs";

/** The contract of one booking, for both sides. Works from the contract itself, so a linked parent can sign. */
export async function ContractScreen({ id }: { id: string }) {
  const side = await mySide(id);
  if (!side) {
    return <EmptyState className="mx-auto mt-4 max-w-[900px]" icon="file" title="No booking here" body="It may have been removed, or it belongs to someone else." action={{ label: "Back to breeding", href: "/breeding" }} />;
  }
  const [contracts, r, settings, tz, note, block] = await Promise.all([loadContracts(id), getBreeding(id), appSettings(), getTz(), noteOk(id), signBlock(id, true)]);
  const current = contracts.rows.find(isLiveContract) ?? contracts.rows[0] ?? null;
  const older = contracts.rows.filter((c) => c !== current);
  const live = current && isLiveContract(current) ? current : null;
  const waited = current ? daysBetween(ymdIn(current.sent_at, tz), todayIn(tz)) : 0;
  const late = current ? isLate(current.state, waited, settings.number("breeding_contract_days", CONTRACT_DAYS_START)) : false;

  return (
    <div className="mx-auto grid max-w-[900px] grid-cols-[minmax(0,1fr)] gap-6">
      <PrintStyles />
      <BackToBooking id={id} side={side} />
      <PageHeader title="Breeding contract" sub="This is not legal advice. Have an attorney read the wording." />
      {contracts.state !== "ok" ? <ErrorState title="The contract didn't load" body="Nothing is lost. Try again in a minute." /> : (
        <>
          {current ? (
            <>
              <div data-print><Card><ContractSheet c={current} tz={tz} waited={waited} late={late} /></Card></div>
              <div><PrintButton /></div>
            </>
          ) : side === "mare" ? (
            <EmptyState icon="file" title="No contract yet" body="The stallion's side hasn't sent one. You'll be told when it's ready to sign." action={{ label: "Back to breeding", href: "/breeding" }} />
          ) : null}
          {block && (side === "mare" ? live?.state === "sent" : !live) && <ParentSigns why={block} />}
          {!block && side === "mare" && live?.state === "sent" && <ContractSign contractId={live.id} noteOk={note} />}
          {side === "stallion" && live?.state === "sent" && <ContractClose contractId={live.id} side="stallion" noteOk={note} />}
          {!block && side === "stallion" && !live && <ContractSend id={id} b={r.row} />}
          {older.length > 0 && (
            <Disclosure summary={`Older versions (${older.length})`}>
              <ul className="grid gap-6">
                {older.map((c) => <li key={c.id} className="border-t border-line pt-4 first:border-0 first:pt-0"><ContractSheet c={c} tz={tz} waited={0} late={false} /></li>)}
              </ul>
            </Disclosure>
          )}
        </>
      )}
    </div>
  );
}
