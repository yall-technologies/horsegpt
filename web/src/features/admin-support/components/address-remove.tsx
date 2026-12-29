import { addressRemoveAction } from "../services/address-remove-action";
import { Section } from "./bits";
import { ReasonForm } from "./reason-form";

/** Takes a short page or horse address away for good. The page itself stays as it is. */
export function AddressRemove() {
  return (
    <Section id="address-remove" title="Take a short address away"
      sub="For an address that is rude or pretends to be somebody. It stops opening at once, printed codes too, and nobody can pick it again. The page itself stays. Words to refuse from the start are in Settings, Words kept out of addresses.">
      <ReasonForm action={addressRemoveAction} hidden={{}} idPrefix="address-remove-form" buttons={[{ value: "remove", label: "Take it away", confirm: "Tap again to take it away" }]}>
        <div className="field"><label htmlFor="address-remove-link">The address or link</label>
          <input id="address-remove-link" name="link" className="input" required maxLength={200} placeholder="/p/their-address" autoCapitalize="none" autoComplete="off" /></div>
      </ReasonForm>
    </Section>
  );
}
