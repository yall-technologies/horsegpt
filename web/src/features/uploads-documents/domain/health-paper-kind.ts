// Which record a health paper is, told by its printed title. Pure.
const plain = (title: string) => title.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** The two short names. A title with one of them is a Coggins, whatever else it says after it. */
const SHORT_NAME = /coggin|\be ?i ?a\b/;
/** "infectious" with the letters a reading often drops, or cut to "inf.": before "anemia" in English, after it in Spanish and French. Never "infection", "info" or "inflammation". */
const INFECTIOUS = "inf(?:e?c?[ct][a-z]*us)?", INFECCIOSA = "(?:inf(?= equina)|infe?c?[ct][a-z]*s[aeo])";
/** The disease spelled out, its other names, and the USDA test form by number: only with "VS", since "form 10/11/2026" is a date. */
const LONG_NAME = new RegExp(`\\b${INFECTIOUS} (?:equine )?ana?emia\\b|\\banemi[ae] (?:equina )?${INFECCIOSA}\\b|\\baie\\b|\\beiav\\b|\\bswamp fever\\b|\\bvs (?:form )?(?:(?:no|number) )?10 11a?\\b(?! \\d)`);
/** What the title of a test may say besides the disease. With any other word (bill, notes, fact sheet, feline) it isn't taken for a test. */
const TEST_WORDS = new Set(("a an and the of for by in on to equine horse horses test tests tested testing lab laboratory report reports result results form certificate health official "
  + "blood serum serology serologic serological diagnostic agid elisa agar gel immunodiffusion negative positive usda aphis vs no number "
  + "january february march april may june july august september october november december jan feb mar apr jun jul aug sep sept oct nov dec "
  + "prueba pruebas de del la el las los en y para examen laboratorio resultado resultados informe formulario certificado oficial diagnostico negativo negativa positivo positiva equina equino equinos sangre "
  + "des du les et pour depistage analyse resultat resultats rapport laboratoire certificat officiel equides equide equin equins negatif positif").split(" "));
/** The name of a laboratory or school brings words no list can hold, so then only these words count against a test. */
const LAB_NAME = /\b(?:laborator(?:y|ies|io|ios|ire|ires)\b(?! (?:tests?|testing|reports?|results?|forms?)\b)|diagnostic cent(?:er|re)|university|universidad|universite|department of agriculture)\b/;
const NOT_A_TEST = /\b(?:facts?|sheets?|info|information|brochure|guide|guidelines|guidance|requirements|instructions|about|notes?|notice|alert|exposure|outbreak|quarantine|reminder|appointment|schedule|invoice|bill|billing|receipt|statement|estimate|quote|fees?|payment|account|orders?|requests?|requisition|submission|consent|custody|permit|passport|research|study|vaccin[a-z]*|vacun[a-z]*|aviso|cuarentena|factura|recibo|solicitud|facture|recu|feline|canine|chicken|avian)\b/;
/** A travel certificate lists the horse's Coggins, so it names the test after its own name. */
const TRAVEL_PAPER = /\bhealth cert|\bcertificate of health\b|\bvet(?:erinar[a-z]*)? inspection\b|\bcertificate of inspection\b|\b(?:export|import|interstate|movement)(?: [a-z]+){0,2} certificate\b|\be?e?cvi\b|\bcertificado (?:de salud|zoosanitario|sanitario)\b|\bcertificat (?:de sante|sanitaire)\b/;
const CERTIFICATE = /\bcertifica(?:te|do|t)\b/;

/** Is a title that spells the disease out the title of a test of one horse? If it isn't sure, it says no. */
function isTest(title: string, name: RegExpExecArray): boolean {
  const before = title.slice(0, name.index);
  if (CERTIFICATE.test(before) && !/\bcertifica(?:te|do|t) (?:of|for|de)\b/.test(before)) return false; // another certificate, which lists the test
  const others = `${before} ${title.slice(name.index + name[0].length)}`;
  if (others.split(" ").every((word) => !word || /^\d+$/.test(word) || TEST_WORDS.has(word))) return true;
  return LAB_NAME.test(others) && !NOT_A_TEST.test(others) && !CERTIFICATE.test(others);
}

export function healthPaperKind(printedTitle: string): string {
  const title = plain(printedTitle);
  const short = title.search(SHORT_NAME), long = LONG_NAME.exec(title), travel = title.search(TRAVEL_PAPER);
  const named = Math.min(short < 0 ? Infinity : short, long?.index ?? Infinity);
  if (travel >= 0 && travel < named && named < Infinity) return "health_certificate";
  if (short >= 0 || (long && isTest(title, long))) return "coggins";
  if (title.includes("vaccin")) return "vaccine_record";
  return title.includes("certificate") ? "health_certificate" : "vet_record";
}
