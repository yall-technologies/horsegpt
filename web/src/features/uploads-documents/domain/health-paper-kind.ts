// Which record a health paper is, told by its printed title. Pure.
const plain = (title: string) => title.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Every name of the test: its short names, and the disease spelled out, with the letters a reading often drops. */
const NAMES = new RegExp("\\b(?:" + [
  "cogg?ing?(?: s|s)?", "e ?i ?a", "eiav", "aie", "swamp fever",
  "(?:equine )?inf(?:e?c?[ct][a-z]*us)? (?:equine )?ana?emia", "anemi[ae] (?:equina )?(?:inf(?= equina)|infe?c?[ct][a-z]*s[aeo])(?: equina| des equides)?",
].join("|") + ")\\b", "g");
/** The USDA test form by its number, never a date. */
const TEST_FORM = /\bvs (?:form )?(?:(?:no|number) )?10 11a?\b(?! \d)/g;
const USDA = /\b(?:(?:united states|u s|us) )?department of agriculture\b|\banimal and plant health inspection service\b/g;

const set = (words: string) => new Set(words.split(" "));
/** Words that say the paper is a test. */
const TEST_WORDS = set("test tests tested testing lab laboratory report result results record form certificate serum serology serologic serological diagnostic agid elisa immunodiffusion negative positive "
  + "prueba pruebas examen laboratorio resultado resultados informe formulario certificado diagnostico negativo negativa positivo positiva "
  + "depistage analyse resultat resultats rapport laboratoire certificat negatif positif");
/** Words that may stand beside them. Any other word (a lab's name, bill, summary, program) means the rule isn't sure. */
const SMALL_WORDS = set("the of for by and equine horse official blood agar gel virus antibody electronic accession usda aphis vs "
  + "january february march april may june july august september october november december jan feb mar apr jun jul aug sep sept oct nov dec "
  + "de del la el las los para equina equino equinos sangre oficial des du les et pour equides equide equin equins officiel");
/** A travel certificate lists the horse's Coggins, so it names the test after its own name. */
const TRAVEL_PAPER = /\bhealth cert|\bcertificate of health\b|\bvet(?:erinar[a-z]*)? inspection\b|\bcertificate of inspection\b|\b(?:export|import|interstate|movement)(?: [a-z]+){0,2} certificate\b|\be?e?cvi\b|\bcertificado (?:de salud|zoosanitario|sanitario)\b|\bcertificat (?:de sante|sanitaire)\b/;

/** Is this plainly the title of the test itself? `title` has a # for each name. If it isn't sure, it says no. */
function isTest(title: string): boolean {
  const own = title.replace(/ and health certificate$/, "").replace(/\b(?:no|number) (?=\d)/g, "");
  // A certificate named before the test is another paper that lists it, unless it is the certificate of this test.
  if (/\bcertifica(?:te|do|t)\b.*#/.test(own.replace(/\bcertifica(?:te|do|t) (?:of|for|de)(?: (?:the|la|del?|negative|test|prueba))* #/, "#"))) return false;
  const words = own.split(" ").filter((word) => word !== "#");
  return words.every((word) => /^\d+$/.test(word) || TEST_WORDS.has(word) || SMALL_WORDS.has(word)) && (!words.length || words.some((word) => TEST_WORDS.has(word)));
}

export function healthPaperKind(printedTitle: string): string {
  const title = plain(printedTitle).replace(TEST_FORM, "# form").replace(NAMES, "#").replace(USDA, "usda");
  const named = title.indexOf("#"), travel = title.search(TRAVEL_PAPER);
  if (travel >= 0 && travel < named) return "health_certificate";
  if (named >= 0 && isTest(title)) return "coggins";
  // Not sure: told by single words.
  if (/coggins|\beia\b/i.test(printedTitle)) return "coggins";
  if (/vaccin/i.test(printedTitle)) return "vaccine_record";
  return /certificate/i.test(printedTitle) ? "health_certificate" : "vet_record";
}
