import { Listing } from "@core/desk/listing";
import { liveNumbers } from "@core/policy/live";
import { myConsents } from "../data/consents";
import { proSwitches } from "../data/switches";
import { ConsentCard } from "./consent-card";

/** For a horse's owner: who asks to add visit records, and a yes or no. */
export async function OwnerRequests() {
  const [consents, on, { owner_consent_reask_days: days }] = await Promise.all([myConsents(), proSwitches(), liveNumbers(["owner_consent_reask_days"])]);
  return (
    <>
      {!on.sendToOwner && <p className="notice">This part is switched off right now. What you saved is kept.</p>}
      <Listing state={consents.state} count={consents.rows.length} what="These requests" icon="horse" empty="Nobody is asking" hint="When your vet, farrier or other professional wants to add a visit to your horse's record, you say yes or no here.">
        <ul className="grid gap-3">{consents.rows.map((c) => <li key={c.id}><ConsentCard consent={c} days={days} on={on.sendToOwner} /></li>)}</ul>
      </Listing>
    </>
  );
}
