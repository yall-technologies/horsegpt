import { isCardCut, type CardData, type StallCardChoices } from "../domain/stall-card";
import { QrSvg } from "./qr";

const QR_SIZE = 140;

/** The card itself, as it prints. Used on one horse's page and when printing many. */
export function StallCardFace({ card, qr, value, className = "" }: { card: CardData; qr: StallCardChoices["qr"]; value: string | null; className?: string }) {
  const about = [card.color, card.breed, card.sex].filter(Boolean).join(" · ");
  const scanWords = isCardCut(card) ? "Scan to read the first part of this card, even with no signal. Not everything fits in the code, so read the rest here." : "Scan with a phone camera to read this card, even with no signal.";
  const heading = "text-[15px] font-bold uppercase tracking-wide";
  return (
    <article data-testid="stall-card" aria-label={`Stall card for ${card.callName}`} className={`grid content-start gap-3 rounded-[16px] border-2 border-ink bg-white p-5 text-ink long-text ${className}`}>
      <header className="border-b-2 border-ink pb-2">
        <h2 className="text-[30px] font-bold leading-tight">{card.callName}</h2>
        {card.registeredName && card.registeredName !== card.callName && <p className="text-[17px]">{card.registeredName}</p>}
        <p className="text-[15px]">{about}{card.foalYear ? <>{about ? " · " : ""}<span>Foaled</span> {card.foalYear}</> : null}</p>
      </header>
      <section>
        <h3 className={heading}>In an emergency call</h3>
        {card.contacts.length ? (
          <ul>{card.contacts.map((c, i) => <li key={i} className="text-[17px]"><span className="font-semibold">{c.name}</span>{c.relation ? ` (${c.relation})` : ""}: <span className="num whitespace-nowrap font-bold">{c.phone}</span></li>)}</ul>
        ) : <p className="text-muted">No contact picked.</p>}
      </section>
      {card.vet && (
        <section>
          <h3 className={heading}>Vet</h3>
          <p className="text-[17px]"><span className="font-semibold">{card.vet.name}</span>{card.vet.business ? `, ${card.vet.business}` : ""}{card.vet.phone && <>: <span className="num whitespace-nowrap font-bold">{card.vet.phone}</span></>}</p>
          {card.vet.afterHours && <p><span>After hours:</span> <span className="num whitespace-nowrap font-bold">{card.vet.afterHours}</span></p>}
        </section>
      )}
      {card.feeding.length > 0 && <section><h3 className={heading}>Feeding</h3><ul>{card.feeding.map((f, i) => <li key={i}>{f}</li>)}</ul></section>}
      {card.medications.length > 0 && <section><h3 className={heading}>Medications</h3><ul>{card.medications.map((m, i) => <li key={i}>{m}</li>)}</ul></section>}
      {card.notes?.trim() && <section><h3 className={heading}>Allergies and notes</h3><p className="text-[17px] font-semibold">{card.notes}</p></section>}
      {value && (
        <footer className="flex items-center gap-3 border-t-2 border-ink pt-3">
          <QrSvg text={value} label={qr === "page" ? `QR code linking to ${card.callName}'s page` : `QR code with this card's text for ${card.callName}`} size={QR_SIZE} level="L" />
          <p className="text-[14px]">{qr === "page" ? "Scan to open this horse's page in HorseGPT. You need to be signed in." : scanWords}</p>
        </footer>
      )}
    </article>
  );
}
