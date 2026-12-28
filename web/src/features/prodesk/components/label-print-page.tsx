import { notFound } from "next/navigation";
import { getTz } from "@core/config/tz";
import { isId } from "@core/desk/form";
import { myDeskPages } from "@core/desk/pages";
import { longDate, todayIn } from "@/lib/care-dates";
import { proStock, stockPage } from "../data/stock";
import { PrintShell } from "./print-shell";

/** A small label for something handed to an owner. */
export async function LabelPrintPage({ params }: { params: Promise<{ stockId: string }> }) {
  const { stockId } = await params, owner = isId(stockId) ? await stockPage(stockId) : null;
  const page = (await myDeskPages()).find((p) => p.id === owner);
  const item = page ? (await proStock(page.id)).rows.find((s) => s.id === stockId) : undefined;
  if (!page || !item?.label_text) notFound();
  const today = todayIn(await getTz());
  return (
    <PrintShell back={`/pro/stock?page=${page.id}`} label="Back to stock">
      <section aria-label={`Label for ${item.name}`} className="grid max-w-[360px] gap-2 border-2 border-ink p-4">
        <h1 className="text-[22px] long-text">{item.name}</h1>
        <p className="whitespace-pre-wrap long-text">{item.label_text}</p>
        <p>{[item.lot && `Lot ${item.lot}`, item.expires_on && `Expires ${longDate(item.expires_on)}`].filter(Boolean).join(". ")}</p>
        <p className="long-text">From {page.name}, {longDate(today)}</p>
        <p>Horse: ______________________</p>
      </section>
    </PrintShell>
  );
}
