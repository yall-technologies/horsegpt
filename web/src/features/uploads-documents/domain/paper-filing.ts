import { cogginsLastDay } from "../../../../lib/vaccines.ts";
import { slugify } from "../../../../lib/events-core.ts";
import { plainNegative } from "./coggins-plain.ts";
import { cleanDate, formFromReading, type CogginsReading } from "./coggins-scan.ts";
import { draftFromFlyer, type FlyerRead } from "./flyer.ts";
import { normName } from "./norm-name.ts";

// What a paper that waited in line becomes once it is read, with nobody there to check it. So nothing is filled in that the
// paper doesn't show: no date, no filing; and a result that isn't proven is left off, which event check-in never takes for a good paper.

/** Nothing could be filed: why, in words the member reads. */
export type SentBack = { back: string };
export type CogginsFiling = { testedOn: string; goodUntil: string; details: Record<string, string>; title: string; body: string };
export const SENT_BACK_TITLE = { coggins: "Your Coggins paper couldn't be filed", event_flyer: "Your event flyer couldn't be filed", other: "Your paper couldn't be read" } as const;
export const NOT_READ = "It couldn't be read. Take a clear, straight-on photo of the whole paper and add it again.";
export const TOOK_TOO_LONG = "It took too long to read, so we stopped. The paper is kept. Have it tried once more, or take a clear, straight-on photo of the whole paper and add that instead.";
export const WONT_OPEN = "The file won't open. Take a clear, straight-on photo of the whole paper and add that instead.";
export const NO_DATE = "The test date couldn't be read. Take a clear, straight-on photo of the whole paper and scan it again.";
/** It turned out to be another kind of paper: it is read as what it is, and the member checks the lines. */
export const OTHER_KIND = {
  coggins: { title: "That paper isn't a Coggins", body: "It doesn't look like a Coggins test, so no Coggins was saved. It is kept in the horse's files and read as what it is. Check what it says in Uploads." },
  event_flyer: { title: "That isn't an event flyer", body: "It doesn't look like an event flyer or prize list, so no event was made. It is kept in your Uploads and read as what it is. Check what it says there." },
} as const;
export const CALL_VET = "Call your vet now: a positive horse can't travel or show.";

const plainName = (name: string) => normName(name).replaceAll(" ", "");

/** `names`: what the horse is called here. A negative counts only when the paper names this horse; a positive always warns.
 *  `scans`: scanned pages. Two can be two horses' papers, so then a negative isn't marked. Null: it isn't a Coggins. */
export function cogginsFiling(read: CogginsReading, names: string[], today: string, scans = 0): CogginsFiling | SentBack | null {
  if (!read.is_coggins) return null;
  const { testDate, expiresOn, result, lab, accessionNo, vetName, horseName } = formFromReading(read);
  if (!testDate || testDate > today || expiresOn <= testDate) return { back: result === "positive" ? `The paper reads POSITIVE. ${CALL_VET} ${NO_DATE}` : NO_DATE };
  const goodUntil = cogginsLastDay(testDate, expiresOn);
  const onPaper = plainName(horseName);
  const sameHorse = onPaper !== "" && names.some((n) => plainName(n) === onPaper);
  const proven = result === "positive" || (result === "negative" && sameHorse && scans <= 1 && plainNegative(read.result)) ? result : "";
  const horse = names[0] ?? "Your horse";
  const details = Object.fromEntries(Object.entries({ result: proven, lab, accession_no: accessionNo, givenBy: vetName, name_on_paper: horseName }).filter(([, v]) => v));
  const dates = `Tested ${testDate}, good until ${goodUntil}.`;
  if (proven === "positive") return { testedOn: testDate, goodUntil, details, title: `${horse}'s Coggins reads POSITIVE`, body: `${dates} ${CALL_VET}` };
  if (proven) return { testedOn: testDate, goodUntil, details, title: `${horse}'s Coggins is saved`, body: `${dates} The result is negative.` };
  const why = scans > 1 ? "It has more than one page, and they can be for different horses" : result !== "negative" || sameHorse ? "The result isn't a plain negative or positive"
    : horseName ? `The paper names ${horseName}, not ${horse}` : "The horse's name couldn't be read";
  return { testedOn: testDate, goodUntil, details, title: `Look at ${horse}'s Coggins`, body: `${dates} ${why}, so no result is marked. Scan the paper again to check it and save.` };
}

const realDay = (day: string | null) => (day && cleanDate(day) === day ? day : null);

export type FlyerFiling = { event: Record<string, string | null>; classes: Record<string, string | number>[]; extras: Record<string, string | number>[]; title: string; body: string };
/** `id`: makes the draft's address its own. Null: it isn't a flyer. */
export function flyerFiling(read: FlyerRead, id: string): FlyerFiling | SentBack | null {
  if (!read.is_event_flyer) return null;
  const startsOn = realDay(read.starts_on);
  if (!startsOn) return { back: "The date of the event couldn't be read, so no event was made. Add a sharper, straight-on photo of the flyer, or the PDF." };
  const d = draftFromFlyer({ ...read, ends_on: realDay(read.ends_on), entries_close: realDay(read.entries_close) }, startsOn);
  const name = d.name.length >= 2 ? d.name : "Event from flyer";
  return {
    event: { name, slug: slugify(name, id), kind: d.kind, starts_on: d.startsOn, ends_on: d.endsOn, venue: d.venue, city: d.city, state: d.state,
      entries_close_at: d.entriesCloseAt, payment_link: d.paymentLink, contact: d.contact, about: d.about },
    classes: d.classes.map((c) => ({ name: c.name, entry_fee_cents: c.feeCents, added_money_cents: c.addedCents })),
    extras: d.extras.map((x) => ({ kind: x.kind, label: x.label, price_cents: x.priceCents })),
    title: "Your event flyer is read", body: `${name} is a draft only you can see. Check it and fix anything that's wrong.`,
  };
}
