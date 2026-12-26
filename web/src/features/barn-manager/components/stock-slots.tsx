import type { ReactNode } from "react";
import { Badge, Photo } from "@core/ui";
import { unitWord } from "@/lib/unit-words";
import { atReorder } from "@/lib/barn-shared";
import { longDate } from "@/lib/care-dates";
import { barnView } from "../data/barn";
import { fileLinks } from "../data/files";
import { optionsFor } from "../data/options";
import { stockMore, stockMoves, type Move, type StockMore } from "../data/stock";
import { MOVES } from "../domain/forms/stock";
import { labelOf } from "../domain/lists";
import { amount, dollars, dots } from "../domain/say";
import { FormButton } from "./form-button";

const SHOWN = 8;

function Moves({ moves, unit }: { moves: readonly Move[]; unit: string | null }) {
  if (!moves.length) return null;
  return (
    <details className="text-[15.5px]">
      <summary className="min-h-12 cursor-pointer content-center text-muted">What came and went</summary>
      <ul className="num grid gap-1">
        {moves.slice(0, SHOWN).map((m) => <li key={m.id} className="long-text">{dots(longDate(m.created_at.slice(0, "2026-01-01".length)), `${m.change > 0 ? "+" : ""}${amount(Number(m.change))} ${unitWord(Number(m.change), unit)}`, m.why === "count" ? "Counted" : labelOf(MOVES, m.why), m.note)}</li>)}
      </ul>
    </details>
  );
}

function More({ s, photo, site, moves, same }: { s: StockMore; photo?: string; site?: string; moves: Move[]; same: number }) {
  return (
    <>
      {photo && <Photo src={photo} alt={`Photo of ${s.name}`} className="h-24 w-24 rounded-[12px] border border-line object-cover" />}
      <p className="long-text text-[15.5px] text-muted">{dots(site, s.business, same > Number(s.on_hand) && `${amount(same)} ${unitWord(same, s.unit)} in all places`, s.reorder_at !== null && `Order more at ${amount(Number(s.reorder_at))}`, s.sell_cents !== null && `sells for ${dollars(Number(s.sell_cents))}`)}</p>
      {s.last_bought_on && <p className="long-text text-[15.5px] text-muted">{dots(`Last bought ${longDate(s.last_bought_on)}`, s.last_bought_from, s.last_price_cents !== null && `${dollars(Number(s.last_price_cents))} each`)}</p>}
      {atReorder(Number(s.on_hand), s.reorder_at) && <p><Badge tone="warn">Time to order</Badge></p>}
      <Moves moves={moves} unit={s.unit} />
    </>
  );
}

/** What the stock board shows under each item: where it is, what came and went, and the buttons that change it. */
export async function stockSlots(): Promise<Record<string, ReactNode>> {
  const { barn, can } = await barnView(Promise.resolve({}));
  if (!barn || !can.team) return {};
  const id = barn.barn_id;
  const [items, moves, options] = await Promise.all([stockMore(id), stockMoves(id), optionsFor(id, ["sites"])]);
  const photos = await fileLinks(items.map((s) => s.photo_path));
  const total = (s: StockMore) => items.filter((x) => x.name.toLowerCase() === s.name.toLowerCase() && x.unit === s.unit).reduce((n, x) => n + Number(x.on_hand), 0);
  return Object.fromEntries(items.map((s) => [s.id, (
    <div key={s.id} className="grid gap-1.5">
      <More s={s} photo={photos[s.photo_path ?? ""]} site={options.sites.find((x) => x.value === s.site_id)?.label} moves={moves.filter((m) => m.item_id === s.id)} same={total(s)} />
      <div className="flex flex-wrap gap-2">
        {can.edit && <FormButton form="stockMove" barn={id} options={options} carry={{ item: s.id }} label="Used or moved" about={s.name} />}
        {can.edit && <FormButton form="stockMore" barn={id} options={options} values={s} label="Place and more" variant="ghost" about={s.name} />}
      </div>
    </div>
  )]));
}
