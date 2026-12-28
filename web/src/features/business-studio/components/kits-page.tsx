import { Fold } from "@core/desk/bits";
import { DeskForm } from "@core/desk/desk-form";
import { Listing } from "@core/desk/listing";
import { ButtonLink } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { dropKit } from "../actions/drop-kit";
import { pageKits, type Kit } from "../data/kits";
import { pageOffers, type Offer } from "../data/offers";
import { isTier, KITS } from "../domain/kits";
import { KitForm } from "./kit-form";
import { StudioFrame, type StudioQuery } from "./studio-frame";

const KitCard = ({ kit, page, offers }: { kit: Kit; page: string; offers: Offer[] }) => (
  <Card className="grid gap-3">
    <h2 className="text-[19px] long-text">{kit.headline ?? "Kit"}</h2>
    <p className="text-muted">{isTier(kit.tier) ? KITS[kit.tier].name : kit.tier}. Scanned {kit.scans === 1 ? "once" : `${kit.scans} times`}.{kit.page_offers ? ` Prints ${kit.page_offers.title}.` : ""}</p>
    <ButtonLink href={`/print/kit/${kit.id}`} variant="primary" icon="doc" className="justify-self-start">Open to print</ButtonLink>
    <Fold title="Change it"><KitForm page={page} kit={kit} offers={offers} /></Fold>
    <Fold title="Take it off"><p className="pb-3 text-muted">The code on paper you already printed will stop opening your page.</p><DeskForm action={dropKit} submit="Take this kit off" variant="danger" small hidden={{ kit: kit.id }} /></Fold>
  </Card>
);

export async function KitsPage({ searchParams }: StudioQuery) {
  const query = await searchParams;
  return (
    <StudioFrame query={query} tab="kits" title="Print kits" sub="Flyers and signs to print at home. The code on them opens your page and counts each scan." needs="kits">
      {async (page, on) => {
        const [kits, offers] = await Promise.all([pageKits(page.id), on.offers ? pageOffers(page.id) : null]), live = (offers?.rows ?? []).filter((o) => o.status === "live");
        return (
          <>
            <Fold title="New kit" open={kits.state === "ok" && kits.rows.length === 0}><KitForm page={page.id} offers={live} /></Fold>
            <Listing state={kits.state} count={kits.rows.length} what="Your kits" icon="qr" empty="No kits yet" hint="Make one above, then print it on any printer.">
              <ul className="grid gap-3">{kits.rows.map((k) => <li key={k.id}><KitCard kit={k} page={page.id} offers={live} /></li>)}</ul>
            </Listing>
          </>
        );
      }}
    </StudioFrame>
  );
}
