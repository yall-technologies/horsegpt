import Link from "next/link";
import { ActionForm } from "@/components/community/action-form";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { Icon, cx } from "@core/ui";
import { setOwnerPageAction } from "../actions/set-owner-page";

type Proof = { slug: string; page_name: string; proof_kind: string };
type Page = { kind: string; slug: string; page_name: string; role: string };
const HOW: Record<string, string> = {
  phone_match: "Their confirmed phone number matches an owner or breeder on the horse's record.",
  email_match: "Their confirmed email matches an owner or breeder on the horse's record.",
  record_match: "The records we hold name them as its owner.",
  breeder_match: "The records name them as its breeder, not its owner. Ask how they still own it.",
  review: "Their claim was looked at by a person before it was approved.",
};
const STRONG = new Set(["record_match", "review"]);
const pageHref = (slug: string) => `/horse/${slug}`;

/** On a horse's ad: has the seller proved they own it, by the horse page they claimed. The seller picks which of their pages this horse is. */
export async function OwnerProof({ listingId, mine }: { listingId: string; mine: boolean }) {
  const sb = await supabaseServer();
  const [proof, pages] = await Promise.all([
    loadRows<Proof>(sb.rpc("listing_owner_proof", { p_listing: listingId })),
    mine ? loadRows<Page>(sb.rpc("registry_my_links")) : null,
  ]);
  if (proof.state === "missing") return null;
  const p = proof.rows[0];
  const owned = (pages?.rows ?? []).filter((x) => x.kind === "horse" && x.role === "owner");
  return (
    <section aria-labelledby="own-h" className="grid gap-2 rounded-[16px] border border-line bg-side p-4">
      <h2 id="own-h" className="text-[19px]">Who owns this horse</h2>
      {proof.state === "error" ? <p className="text-[15px]">This can&rsquo;t be read right now. Reload in a minute.</p>
        : p ? (
          <>
            <p className="flex items-start gap-2 font-semibold"><Icon name={STRONG.has(p.proof_kind) ? "shield" : "alert"} className={cx("mt-0.5 shrink-0", STRONG.has(p.proof_kind) ? "text-ok" : "text-muted")} />
              <span className="min-w-0 long-text">{mine ? "You claimed" : "The seller claimed"} <Link href={pageHref(p.slug)} className="underline">{p.page_name}</Link> as its owner.</span></p>
            <p className="text-[15px]">{mine ? "Buyers see this on your ad." : `${HOW[p.proof_kind] ?? HOW.review} Before you pay, see the registration papers and check they name this horse and the seller.`}</p>
            {mine && <ActionForm action={setOwnerPageAction} submit="Take it off my ad" variant="secondary" hidden={{ listing: listingId, page: "" }} />}
          </>
        ) : !mine ? <p className="text-[15px]">The seller hasn&rsquo;t proved to us that they own this horse. Ask to see the registration papers with their name on them before you pay.</p>
        : owned.length ? (
          <ActionForm action={setOwnerPageAction} submit="Show it on my ad" variant="secondary" hidden={{ listing: listingId }}>
            <div className="field"><label htmlFor="own-page">Which of your horses is this?</label>
              <select id="own-page" name="page" required className="input min-h-12">{owned.map((x) => <option key={x.slug} value={x.slug}>{x.page_name}</option>)}</select>
              <p className="hint">Buyers see that you claimed it and how we checked. If you change the ad&rsquo;s title or horse, add it again.</p></div>
          </ActionForm>
        ) : <p className="text-[15px]">Show buyers it&rsquo;s yours. <Link href="/horse" className="underline">Find your horse&rsquo;s page</Link>, claim it as its owner, then come back here.</p>}
    </section>
  );
}
