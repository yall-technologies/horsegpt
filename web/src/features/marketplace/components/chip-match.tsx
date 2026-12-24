import Link from "next/link";
import { ActionForm } from "@/components/community/action-form";
import { supabaseServer } from "@core/supabase/server";
import { checkChipAction } from "../actions/check-chip";

/** On a horse's ad: is there a microchip on file, and a box to check the one the buyer reads. The seller sees how to add one. */
export async function ChipMatch({ listingId, animalId, mine }: { listingId: string; animalId: string | null; mine: boolean }) {
  const { data } = await (await supabaseServer()).rpc("listing_has_chip", { p_listing: listingId });
  if (mine && data === true) return null;
  return (
    <section aria-labelledby="chip-h" className="grid gap-2 rounded-[16px] border border-line bg-side p-4">
      <h2 id="chip-h" className="text-[19px]">Microchip</h2>
      {mine ? <p className="text-[15px]">{animalId ? "Add this horse's chip number and buyers can check it's the horse in your ad. They never see the number." : "Link this ad to one of your horses, then add its chip number, so buyers can check it."}{" "}
          <Link href={animalId ? "/video/identify" : `/market/${listingId}/edit`} className="underline">{animalId ? "Add the chip number" : "Edit the ad"}</Link></p>
        : data !== true ? <p className="text-[15px]">The seller hasn&rsquo;t put a microchip on file. Ask for the number, and have a vet read it before you pay.</p>
        : (
          <>
            <p className="text-[15px]">The seller has one on file. When you see the horse, have its chip read and check it here.</p>
            <ActionForm action={checkChipAction} submit="Check it" variant="secondary" hidden={{ listing: listingId }}>
              <div className="field"><label htmlFor="chip">Number from the chip reader</label>
                <input id="chip" name="chip" className="input min-h-12" inputMode="numeric" autoComplete="off" required maxLength={40} /></div>
            </ActionForm>
          </>
        )}
    </section>
  );
}
