// Which record a health paper is, told by its printed title. Pure.
const plain = (title: string) => title.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** The two short names. A title with one of them is a Coggins, whatever else it says after it. */
const SHORT_NAME = /coggin|\be ?i ?a\b/;
/** The disease spelled out (English, Spanish, French), its other names, and the number of the USDA test form. */
const LONG_NAME = /\binf[a-z]* (?:equine )?ana?emia\b|\banemi[ae] (?:equina )?inf[a-z]*|\baie\b|\beiav\b|\bswamp fever\b|\b(?:vs|form)(?: form)?(?: no| number)? 10 11a?\b/;
/** Papers about the disease that aren't a test of one horse, and the same words for other animals. */
const NOT_A_TEST = /\b(?:fact ?sheets?|brochure|guide|guidelines|requirements|notice|alert|exposure|quarantine|reminder|invoice|receipt|permit|passport|vaccin[a-z]*|vacun[a-z]*|aviso|cuarentena|factura|feline|canine|chicken)\b/;
/** A travel health certificate lists the horse's Coggins, so it names the disease after its own name. */
const TRAVEL_PAPER = /\bhealth cert|\bcertificate of health\b|\bveterinar[a-z]* inspection\b|\be?e?cvi\b|\bcertificado (?:de salud|zoosanitario|sanitario)\b|\bcertificat (?:de sante|sanitaire)\b/;

export function healthPaperKind(printedTitle: string): string {
  const title = plain(printedTitle);
  const short = title.search(SHORT_NAME), long = title.search(LONG_NAME), travel = title.search(TRAVEL_PAPER);
  const named = short < 0 ? long : long < 0 ? short : Math.min(short, long);
  if (named >= 0 && travel >= 0 && travel < named) return "health_certificate";
  if (short >= 0 || (long >= 0 && !NOT_A_TEST.test(title))) return "coggins";
  if (title.includes("vaccin")) return "vaccine_record";
  return title.includes("certificate") ? "health_certificate" : "vet_record";
}
