import { KeepForm } from "./keep-forms";
import { buttonClass } from "@core/ui";
import { CAP_REF } from "../config/caps";

// Share a collection by pasting a member page link.
export function ShareCollectionForm({ collection }: { collection: string }) {
  return (
    <KeepForm what="share_collection" hidden={{ collection }}>
      {(p) => (<>
        <input name="who" required maxLength={CAP_REF} placeholder="Paste a member page link to share" aria-label="Member page link" className="input min-h-12 grow" />
        <button type="submit" disabled={p} className={buttonClass("secondary", "md")}>Share</button>
      </>)}
    </KeepForm>
  );
}
