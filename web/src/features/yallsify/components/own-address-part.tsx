import { Part } from "@core/desk/bits";
import { DeskForm } from "@core/desk/desk-form";
import { TextField } from "@core/desk/fields";
import { checkOwnAddress } from "../actions/check-own-address";
import { setOwnAddress } from "../actions/set-own-address";
import { proofName } from "../domain/own-address";
import type { Site } from "../domain/site";

/** A web address the owner already has, and the key that proves it is theirs. */
export const OwnAddressPart = ({ site }: { site: Site }) => (
  <Part id="address" title="Your own web address">
    <DeskForm action={setOwnAddress} submit="Save this address" variant="secondary" hidden={{ site: site.id }} keep>
      <TextField name="domain" label="An address you already own" hint="Leave it empty to take it off." placeholder="your-ranch.com" value={site.domain} />
    </DeskForm>
    {site.domain && site.domain_ok_at && <p role="status" className="notice">{site.domain} is proven to be yours. HorseGPT still has to add it on our side before it opens.</p>}
    {site.domain && !site.domain_ok_at && (
      <>
        <p>Where you bought the address, add a record with these three things. Then check it here.</p>
        <dl className="grid gap-2">
          <div><dt className="label">Kind</dt><dd>TXT</dd></div>
          <div><dt className="label">Name</dt><dd className="long-text select-all">{proofName(site.domain)}</dd></div>
          <div><dt className="label">Value</dt><dd className="long-text select-all">{site.domain_key}</dd></div>
        </dl>
        <DeskForm action={checkOwnAddress} submit="Check it now" hidden={{ slug: site.slug }} />
      </>
    )}
  </Part>
);
