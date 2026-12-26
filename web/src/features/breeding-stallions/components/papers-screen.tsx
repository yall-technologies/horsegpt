import "server-only";
import { loadRows } from "@core/data/safe";
import { getTz } from "@core/config/tz";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { supabaseServer } from "@core/supabase/server";
import { PrintStyles } from "@/components/tools/print-styles";
import { PrintButton } from "@/components/riding/print-button";
import { getBreeding } from "@/lib/data/breeding";
import { certificateBlockers, isLiveContract, registrationGaps } from "../domain/contract-words";
import { loadCertificate } from "../services/load-certificate";
import { loadContracts } from "../services/load-contracts";
import { regNumbers } from "../services/reg-numbers";
import { signBlock } from "../services/sign-block";
import { mySide } from "../services/my-side";
import { BackToBooking } from "./papers-back";
import { CertificatePart } from "./papers-certificate";
import { FoalFacts } from "./papers-facts";
import { RegistrationGaps } from "./papers-gaps";

type Horse = { id: string; name: string };

/** Everything needed to register the foal, printable, for both sides. */
export async function PapersScreen({ id }: { id: string }) {
  const side = await mySide(id);
  if (!side) {
    return <EmptyState className="mx-auto mt-4 max-w-[900px]" icon="file" title="No breeding here" body="It may have been removed, or it belongs to someone else." action={{ label: "Back to breeding", href: "/breeding" }} />;
  }
  const [r, cert, contracts, tz, numbers, block] = await Promise.all([getBreeding(id), loadCertificate(id), loadContracts(id), getTz(), regNumbers([id]), signBlock(id)]);
  const b = r.row;
  // What was signed is what shows; the breeding fills in anything the signed copy left blank.
  const signed = cert?.facts ?? (b ? null : contracts.rows.find(isLiveContract)?.terms ?? null);
  const ids = [b?.mare_animal_id, b?.stallion_animal_id, b?.foal_animal_id].filter((x): x is string => Boolean(x));
  const horses = ids.length ? await loadRows<Horse>((await supabaseServer()).from("animals").select("id,name").in("id", ids)) : { rows: [] as Horse[] };
  const horse = (x?: string | null) => horses.rows.find((h) => h.id === x);
  const facts = {
    mare: signed?.mare ?? b?.mare_name ?? null, stallion: signed?.stallion ?? b?.stallion_name ?? null,
    mareRegistry: signed?.mare_registry ?? numbers.get(id)?.mare ?? null,
    stallionRegistry: signed?.stallion_registry ?? numbers.get(id)?.stallion ?? null,
    bredDates: signed?.bred_dates?.length ? signed.bred_dates : b?.bred_dates ?? [], method: signed?.method ?? b?.method ?? null,
    foaledOn: signed?.foaled_on ?? b?.foaled_on ?? null, foalSex: signed?.foal_sex ?? b?.foal_sex ?? null, foalColor: signed?.foal_color ?? b?.foal_color ?? null,
    foalName: horse(b?.foal_animal_id)?.name ?? signed?.foal ?? null,
  };
  const known = Boolean(b || signed);
  const blockers = b ? certificateBlockers({ status: b.status, foaledOn: b.foaled_on, feeCents: b.fee_cents ?? null, paidCents: b.fee_paid_cents ?? null }) : null;

  return (
    <div className="mx-auto grid max-w-[900px] grid-cols-[minmax(0,1fr)] gap-6">
      <PrintStyles />
      <BackToBooking id={id} side={side} />
      <PageHeader title="Foal papers" sub="What you need to register the foal." />
      {r.state === "error" || contracts.state === "error" ? <ErrorState title="The papers didn't load" body="Nothing is lost. Try again in a minute." />
        : !known ? <EmptyState icon="file" title="Nothing to show yet" body="The details show here once a contract or the breeder's certificate is signed." action={{ label: "See the contract", href: `/breeding/${id}/contract` }} />
        : (
          <>
            <div data-print>
              <Card className="grid gap-5">
                <FoalFacts {...facts} />
                <CertificatePart id={id} side={side} cert={cert} blockers={blockers} tz={tz} block={block} />
              </Card>
            </div>
            <div><PrintButton /></div>
            {b && <RegistrationGaps foalId={b.foal_animal_id} gaps={registrationGaps({ ...facts, breedingId: id, mareId: b.mare_animal_id, stallionId: b.stallion_animal_id, foalId: b.foal_animal_id, certified: Boolean(cert) })} />}
          </>
        )}
    </div>
  );
}
