import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/producer/print-button";
import { db } from "@core/data/db";
import { isId } from "@core/desk/form";
import { myDeskPages } from "@core/desk/pages";
import { oneKit } from "../data/kits";
import { isTier, KITS } from "../domain/kits";
import { offerValue } from "../domain/offer";
import { KitSheets } from "./kit-sheets";

/** One kit, ready for a home printer. Only the page's own people can open it. */
export async function KitPrintPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, kit = isId(id) ? await oneKit(id) : null;
  const page = (await myDeskPages()).find((p) => p.id === kit?.business_id);
  if (!kit || !page || !isTier(kit.tier)) notFound();
  const { sb } = await db(), { data } = await sb.from("profiles").select("city,state").eq("id", page.id).maybeSingle();
  const at = data as { city: string | null; state: string | null } | null;
  const words = { name: page.name, place: [at?.city, at?.state].filter(Boolean).join(", ") || null, headline: kit.headline ?? page.name, line: kit.line, code: kit.code, offer: kit.page_offers ? { title: kit.page_offers.title, code: kit.page_offers.code, value: offerValue(kit.page_offers) } : null };
  return (
    <main id="main" className="mx-auto grid max-w-[900px] gap-6 p-4 print:max-w-none print:p-0">
      <div className="flex flex-wrap items-center gap-4 print:hidden"><Link href={`/business/studio/kits?page=${page.id}`} className="inline-flex min-h-12 items-center underline">Back to print kits</Link><PrintButton /></div>
      <h1 className="print:hidden">{words.headline}</h1>
      <KitSheets sheets={KITS[kit.tier].sheets} words={words} />
    </main>
  );
}
