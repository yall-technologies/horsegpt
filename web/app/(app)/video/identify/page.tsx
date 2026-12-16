import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { ChipSearch } from "@/components/video/chip-search";
import { PhotoReviewForm } from "@/components/video/photo-review-form";
import { callName, listHorses } from "@/lib/data/care";

export const metadata: Metadata = { title: "Identify a horse" };

// Identify a horse: (a) by microchip number, (b) by a photo of its markings compared with your horses.
export default async function IdentifyPage() {
  const horses = (await listHorses()).rows.map((h) => ({ id: h.id, name: callName(h) }));
  return (
    <>
      <p className="mb-2 text-[15px]"><Link href="/video">Video and photo AI</Link></p>
      <PageHeader title="Identify a horse" sub="By microchip number, or by a photo of the horse's color and markings." />
      <div className="grid max-w-[860px] gap-8">
        <section aria-labelledby="chip" className="grid gap-3">
          <h2 id="chip" className="text-[19px]">By microchip</h2>
          <div className="rounded-[14px] border border-gold-line bg-gold-soft p-4 text-[15px]">
            <p><strong>Your phone can&apos;t read the chip itself.</strong> Horse microchips answer a 134.2 kHz ISO chip reader held against the left side of the neck, which a vet, a rescue or many barns have. Phone NFC works on a different signal. Read the number with a reader (or from the vet&apos;s paperwork or the chip&apos;s sticker), then type it here.</p>
            <p className="mt-2">For a horse that isn&apos;t yours, a free lookup can tell you which registry holds the chip: <a href="https://www.petmicrochiplookup.org/" target="_blank" rel="noreferrer">AAHA Universal Pet Microchip Lookup</a>. About the 15-digit chip numbers: <a href="https://en.wikipedia.org/wiki/ISO_11784_and_ISO_11785" target="_blank" rel="noreferrer">ISO 11784 and 11785</a>.</p>
          </div>
          <ChipSearch horses={horses} />
        </section>

        <section aria-labelledby="marks" className="grid gap-3">
          <h2 id="marks" className="text-[19px]">By markings</h2>
          <p className="text-[15px] text-muted">The AI describes the horse&apos;s color and face and leg markings, then compares them with {horses.length ? `your ${horses.length === 1 ? "horse" : `${horses.length} horses`} (their markings and photos on file)` : "your horses once you add them"}.</p>
          <PhotoReviewForm kind="markings" horses={horses} askHorse={false} />
        </section>
      </div>
    </>
  );
}
