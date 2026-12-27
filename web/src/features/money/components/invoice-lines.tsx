import { dollars } from "../domain/dollars";

/** An invoice's lines and total, the same on the barn's screen, the print-out and the private link. */
export function InvoiceLines({ lines }: { lines: { id: string; description: string; qty: number; unitCents: number; cents: number; horse?: string }[] }) {
  return (
    <ul className="divide-y divide-line">
      {lines.map((l) => (
        <li key={l.id} className="flex gap-3 py-2">
          <span className="long-text min-w-0 flex-1">{l.description}
            <span className="block text-[14.5px] text-muted">{l.horse ? `${l.horse} · ` : ""}{l.qty} × {dollars(l.unitCents)}</span></span>
          <span className="num font-semibold">{dollars(l.cents)}</span>
        </li>
      ))}
    </ul>
  );
}
