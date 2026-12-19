
const MIN_CARD_DIGITS = 13;


// ---------- Privacy ----------

const PHONE = /(?:\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]\d{4}\b/g;

const STREET = /\b\d{1,6}\s+(?:[NSEW]\.?\s+)?(?:[A-Za-z0-9.']+\s+){0,4}(?:St|Street|Rd|Road|Ave|Avenue|Ln|Lane|Dr|Drive|Hwy|Highway|Blvd|Boulevard|Ct|Court|Way|Trl|Trail|Pkwy|Cir|Circle|Pl|Place)\b\.?/gi;

const POBOX = /\b(?:P\.?\s?O\.?\s?)?Box\s+\d+\b/gi;

const EMAIL = /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g;

const CARD = /\b(?:\d[ -]?){13,19}\b/g;


// Takes personal street addresses, phone numbers, emails and card numbers out of text read from a paper.
export function maskPrivate(text: string): string {
  return text
    .replace(EMAIL, "[email hidden]")
    .replace(CARD, (m) => (m.replace(/\D/g, "").length >= MIN_CARD_DIGITS ? "[number hidden]" : m))
    .replace(PHONE, "[phone hidden]")
    .replace(POBOX, "[address hidden]")
    .replace(STREET, "[address hidden]");
}
