import { notFound } from "next/navigation";
import { getTz } from "@core/config/tz";
import { dayOf } from "@core/desk/days";
import { isId } from "@core/desk/form";
import { Listing } from "@core/desk/listing";
import { ButtonLink } from "@core/ui/button";
import { timeIn } from "@/lib/care-dates";
import { proStock, stockLog, stockPage } from "../data/stock";
import { onHand } from "../domain/stock";
import { moveWords } from "../domain/stock-log";
import { ProFrame, type ProQuery } from "./pro-frame";

/** The screen shows this many lines; the spreadsheet holds every one. */
const SHOWN = 500;

/** One item's log, newest first. Nothing here can be edited. */
export async function StockLogPage({ params, searchParams }: ProQuery & { params: Promise<{ id: string }> }) {
  const [{ id }, query] = await Promise.all([params, searchParams]), owner = isId(id) ? await stockPage(id) : null;
  if (!owner) notFound();
  return (
    <ProFrame asked={owner} tab="stock" title="Stock log" path="/pro/stock" back={{ href: `/pro/stock?page=${query.page ?? owner}`, label: "Stock" }}>
      {async ({ page, on }) => {
        const [stock, log, tz] = await Promise.all([proStock(page.id), stockLog(id, SHOWN + 1), getTz()]), item = stock.rows.find((s) => s.id === id);
        if (!item) return <p className="notice">{on.drugLog ? "That item didn't load. Reload the page to try again." : "This part is switched off right now. What you saved is kept."}</p>;
        const label = `${item.name}${item.lot ? `, lot ${item.lot}` : ""}`;
        return (
          <>
            <h2 className="text-[20px] long-text">{label}: {onHand(item)} on hand</h2>
            <p className="notice">This log can&rsquo;t be changed. Fix a mistake by adding a recount.</p>
            <ButtonLink href={`/pro/stock/${id}/file`} icon="file" prefetch={false} className="justify-self-start">Download as a spreadsheet</ButtonLink>
            <Listing state={log.state} count={log.rows.length} what="The log" icon="clock" empty="Nothing written down yet" hint="Go back to Stock and take some in to start the count.">
              {log.rows.length > SHOWN && <p className="notice">These are the newest {SHOWN} lines. The spreadsheet has every line.</p>}
              <ol className="divide-y divide-line rounded-[16px] border border-line bg-card">
                {log.rows.slice(0, SHOWN).map((m) => (
                  <li key={m.id} className="grid gap-1 p-4">
                    <p className="font-semibold long-text">{moveWords(m.why, m.qty, m.left_after, item.unit)}</p>
                    <p className="text-[14.5px] text-muted long-text">{dayOf(m.at, tz)} at {timeIn(m.at, tz)} by {m.who}</p>
                    {m.item !== label && <p className="long-text">Named that day: {m.item}</p>}
                    {(m.horse_name || m.witness || m.note) && <p className="long-text">{[m.horse_name && `Horse: ${m.horse_name}`, m.witness && `Witness: ${m.witness}`, m.note].filter(Boolean).join(". ")}</p>}
                  </li>
                ))}
              </ol>
            </Listing>
          </>
        );
      }}
    </ProFrame>
  );
}
