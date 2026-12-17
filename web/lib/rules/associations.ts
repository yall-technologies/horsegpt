// Associations whose rulebooks members can open from /rules, and what each one publishes about medication.
// Every link and fact below was opened and read on CHECKED (web fetch of the official page or PDF). A link is only
// listed when it resolved; a fact is only listed when the official page said it. Nothing here is a withdrawal time,
// a dose or medical advice. Re-check each entry when an association publishes a new edition.

export const CHECKED = "2026-12-16";

export type Link = { label: string; url: string; checked: string };
export type MedFact = { text: string; source: Link };

export type Association = {
  key: string;                 // address on /rules/<key>
  short: string;               // "NBHA"
  name: string;                // full name
  sports: string;              // what it runs, plain words
  rulebook: Link & { edition: string; format: "pdf" | "web" };
  more?: Link[];               // other official pages (rule book page, chapters, app)
  contents: string[];          // what's in the rulebook, from its contents page
  searchHint: string;          // words the rule search uses for this association
  patterns?: Link[];           // official pattern PDFs or the rulebook section that holds them (link out only)
  medication?: { kind: string; facts: MedFact[]; links: Link[] };
};

const at = (label: string, url: string): Link => ({ label, url, checked: CHECKED });

export const ASSOCIATIONS: Association[] = [
  {
    key: "nbha", short: "NBHA", name: "National Barrel Horse Association", sports: "Barrel racing (divisions, youth, seniors)",
    rulebook: { ...at("NBHA 2026 Season Official Rulebook (PDF)", "https://nbha.com/wp-content/uploads/2025/12/NBHA-Rulebook-2026-Edition.pdf"), edition: "2026 season", format: "pdf" },
    more: [at("NBHA official rulebook page", "https://nbha.com/official-rulebook/")],
    contents: ["A: Competition rules (the cloverleaf pattern, arena set-up)", "B: Show sanctioning", "C: Earned points", "D: Payout",
      "E: State, Super and World shows", "F: Penalties and disqualifications", "G: Dress code", "H: Protests and complaints", "I: NBHA intellectual property"],
    searchHint: "NBHA barrel",
  },
  {
    key: "wpra", short: "WPRA", name: "Women's Professional Rodeo Association", sports: "Pro rodeo barrel racing, breakaway and tie-down roping, futurities and derbies",
    rulebook: { ...at("WPRA rule book page (current rule book PDF)", "https://wpra.com/?p=4396"), edition: "2027 (the edition the rule book page lists as current)", format: "web" },
    more: [at("WPRA 2025 rule book (PDF)", "https://wpra.com/pdfs/WPRA0128-Rulebook_2025.pdf")],
    contents: ["Bylaws: membership, officers, elections, directors, circuits, violations and penalties", "Rodeo rules: entries, payoffs, competition, arena procedures, standings, championship events",
      "Equine medications and prohibited substances", "Junior rules", "Futurity and derby rules", "Roping rules"],
    searchHint: "WPRA barrel rodeo",
    medication: {
      kind: "A rule book chapter on equine medications and prohibited substances",
      facts: [{ text: "The WPRA rule book has a chapter titled \"Equine Medications and Prohibited Substances\" (Chapter 18 in the 2025 edition).",
        source: at("WPRA 2025 rule book (PDF)", "https://wpra.com/pdfs/WPRA0128-Rulebook_2025.pdf") }],
      links: [at("WPRA rule book page", "https://wpra.com/?p=4396")],
    },
  },
  {
    key: "prca", short: "PRCA", name: "Professional Rodeo Cowboys Association", sports: "Pro rodeo: rough stock and timed events",
    rulebook: { ...at("2026 PRCA Rule Book (PDF)", "https://prorodeo.org/Documents/Portal/Home/PrcaBusiness/2026-PRCA-Rule-Book.pdf"), edition: "2026 (revised Oct 1, 2025)", format: "pdf" },
    contents: ["Articles of incorporation and bylaws", "Rodeo entries, drawing positions and drawing stock", "Payoff, turn-outs and doctor releases",
      "Rodeo livestock and humane treatment of rodeo animals", "Riding events and timed events", "Conduct, discipline, points and standings"],
    searchHint: "PRCA rodeo",
  },
  {
    key: "aqha", short: "AQHA", name: "American Quarter Horse Association", sports: "Quarter Horse shows, racing and registration",
    rulebook: { ...at("AQHA rulebook page (PDF in English and Spanish, and the rulebook app)", "https://www.aqha.com/aqha-rulebook"), edition: "2027", format: "web" },
    contents: ["The Official Handbook of Rules and Regulations: registration, showing, racing, judging and conduct", "Drugs and medications rules", "Class rules, including speed events"],
    searchHint: "AQHA",
    medication: {
      kind: "Drug and medication rules with a public medications database",
      facts: [
        { text: "AQHA's medications database sorts substances as Prohibited, Conditionally Permitted or Quantitatively Restricted.", source: at("AQHA medications database", "https://www.aqha.com/aqha-medications-database") },
        { text: "The database page says the official sources are the AQHA Official Handbook of Rules and Regulations and the AQHA Guidelines and Rules for Drugs and Medications.", source: at("AQHA medications database", "https://www.aqha.com/aqha-medications-database") },
        { text: "AQHA says it does not give medication advice and that members should talk to a licensed veterinarian.", source: at("AQHA medications database", "https://www.aqha.com/aqha-medications-database") },
      ],
      links: [at("AQHA medications database", "https://www.aqha.com/aqha-medications-database"), at("AQHA rulebook", "https://www.aqha.com/aqha-rulebook")],
    },
  },
  {
    key: "apha", short: "APHA", name: "American Paint Horse Association", sports: "Paint Horse shows, racing and registration",
    rulebook: { ...at("APHA rule book page (2026 Rule Book PDF)", "https://www.apha.com/rule-book"), edition: "2026", format: "web" },
    contents: ["The 2026 APHA Rule Book (replaces all earlier editions)", "Rule change proposals passed for the 2027 rule book", "Show management information, including drug and medication info"],
    searchHint: "APHA Paint",
    medication: {
      kind: "Drug and medication information for shows",
      facts: [{ text: "APHA's rule book page links a \"Drug & Medication Info\" document for show management.", source: at("APHA rule book page", "https://www.apha.com/rule-book") }],
      links: [at("APHA rule book page", "https://www.apha.com/rule-book")],
    },
  },
  {
    key: "nrha", short: "NRHA", name: "National Reining Horse Association", sports: "Reining",
    rulebook: { ...at("2026-2027 NRHA Handbook (PDF)", "https://nrha.com/wp-content/uploads/2026/05/2026-NRHA-Handbook.pdf"), edition: "2026-2027", format: "pdf" },
    more: [at("NRHA handbook page", "https://nrha.com/handbook")],
    contents: ["General rules, including disciplinary procedures and medications", "Show rules: membership, Non Pro, licensing, categories, event approval",
      "Youth show rules", "Freestyle reining", "Show stewards and judges", "Rules for judging, judges' guide and judging diagrams"],
    searchHint: "NRHA reining",
    patterns: [at("NRHA reining patterns 1 to 18, plus A and B (PDF)", "https://nrha.com/wp-content/uploads/2026/01/patterns.pdf")],
    medication: {
      kind: "Animal Welfare and Medications Policy with medication testing",
      facts: [
        { text: "Horses shown in NRHA approved classes are subject to medications testing (exhibition and para-reining classes are exceptions).", source: at("2026-2027 NRHA Handbook (PDF)", "https://nrha.com/wp-content/uploads/2026/05/2026-NRHA-Handbook.pdf") },
        { text: "The 2026 Animal Welfare and Medications Policy took effect January 1, 2026.", source: at("NRHA welfare page", "https://nrha.com/welfare/") },
        { text: "NRHA says it does not condone drugs or foreign substances used to alter performance, and supports necessary treatments for the horse's health.", source: at("NRHA welfare page", "https://nrha.com/welfare/") },
      ],
      links: [at("NRHA 2026 Animal Welfare and Medications Policy (PDF)", "https://nrha.com/wp-content/uploads/2025/12/NRHA_Animal_Welfare___Medications_Policy.pdf"),
        at("NRHA medications FAQ (PDF)", "https://nrha.com/wp-content/uploads/2026/04/NRHA-Medications-FAQ_2026-2.pdf")],
    },
  },
  {
    key: "nrcha", short: "NRCHA", name: "National Reined Cow Horse Association", sports: "Reined cow horse: herd, reined and cow work, boxing",
    rulebook: { ...at("2026 NRCHA Rule Book (PDF)", "https://www.nrcha.com/wp-content/uploads/2025/11/2026-NRCHARuleBook-FINAL.pdf"), edition: "2026 (effective Nov 16, 2025)", format: "pdf" },
    more: [at("NRCHA rule book page", "https://www.nrcha.com/rule-book"), at("2026 rule changes (PDF)", "https://www.nrcha.com/wp-content/uploads/2025/11/Rule-Changes-for-2026.pdf")],
    contents: ["Bylaws", "General rules for shows and contests; Non Pro and Youth definitions", "Divisions, approved classes and world show qualification",
      "Appointments, equipment and broken equipment", "Payout, points and year-end awards", "Limited age and special events", "Discipline and ethics, including the statement on animal use",
      "Judging, scoring, patterns and markers, pattern descriptions and score sheets"],
    searchHint: "NRCHA cow horse",
    patterns: [at("NRCHA rule book: section 20, Patterns & Markers (PDF)", "https://www.nrcha.com/wp-content/uploads/2025/11/2026-NRCHARuleBook-FINAL.pdf")],
  },
  {
    key: "ncha", short: "NCHA", name: "National Cutting Horse Association", sports: "Cutting",
    rulebook: { ...at("NCHA rules and resources (official online rules)", "https://www.nchacutting.com/resources"), edition: "2026 (Rule Book Issue No. 79)", format: "web" },
    contents: ["Constitution and bylaws", "Standing rules for shows, judging and conduct", "Standing Rule 35 (zero tolerance) and 35A (medication)"],
    searchHint: "NCHA cutting",
    medication: {
      kind: "Zero tolerance and medication standing rules, with drug testing",
      facts: [
        { text: "NCHA's medication rules are Standing Rule 35 (Zero Tolerance) and Standing Rule 35A (Medication).", source: at("NCHA rules and resources", "https://www.nchacutting.com/resources") },
        { text: "A Medication Review Committee reviews lab results from drug testing under the medication rules.", source: at("NCHA rules and resources", "https://www.nchacutting.com/resources") },
        { text: "NCHA says the official online version of its rules is the one that counts.", source: at("NCHA rules and resources", "https://www.nchacutting.com/resources") },
      ],
      links: [at("NCHA rules and resources", "https://www.nchacutting.com/resources")],
    },
  },
  {
    key: "usef", short: "USEF", name: "US Equestrian (United States Equestrian Federation)", sports: "Hunter/jumper, dressage, eventing, breed and western divisions at US Equestrian shows",
    rulebook: { ...at("USEF Rulebook (online, by chapter)", "https://usef.org/compete/resources-forms/rules-regulations/rulebook"), edition: "Effective Dec 1, 2026", format: "web" },
    more: [at("General Rules (GR) chapter", "https://usef.org/forms-pubs/s9SeSv4S0Sc/gr--general-rules"), at("Dressage Division (DR) chapter", "https://www.usef.org/forms-pubs/F3p8pgrWgAo/dr-dressage-division")],
    contents: ["General Rules GR1 to GR13: definitions, membership, licensing, drugs and medications (GR4), protests and penalties, conduct, officials",
      "Division chapters from Andalusian/Lusitano to Western, including Hunter/Jumper, Dressage, Eventing and Western Dressage"],
    searchHint: "USEF",
    medication: {
      kind: "Equine Drugs and Medications Program (GR4) with blood, urine and hair testing",
      facts: [
        { text: "The rulebook's General Rules include GR4, Drugs and Medications.", source: at("USEF Rulebook", "https://usef.org/compete/resources-forms/rules-regulations/rulebook") },
        { text: "The program uses veterinarians and technicians to collect blood and urine samples from horses at USEF events; hair can also be tested since July 1, 2025.", source: at("USEF Drugs & Medications", "https://www.usef.org/compete/regulation/drugs-medications") },
        { text: "Veterinarians treating horses on competition grounds must register with US Equestrian (GR 843, from December 1, 2025).", source: at("USEF Drugs & Medications", "https://www.usef.org/compete/regulation/drugs-medications") },
        { text: "Supplements aren't FDA regulated; USEF lets members send a photo of a supplement's ingredient list for a prohibited-substance check.", source: at("USEF Drugs & Medications", "https://www.usef.org/compete/regulation/drugs-medications") },
        { text: "Drugs and medications hotline: 800-633-2472.", source: at("USEF Drugs & Medications", "https://www.usef.org/compete/regulation/drugs-medications") },
      ],
      links: [at("USEF Drugs & Medications", "https://www.usef.org/compete/regulation/drugs-medications"),
        at("2026 Equine Drugs & Medications Guidelines", "https://www.usef.org/forms-pubs/2Zp2C_YKs4s/2026-equine-drugs-medications"),
        at("Medication Report Form (electronic)", "https://www.usef.org/forms-pubs/2X-us7xYkiw/medication-report-form---electronic")],
    },
  },
  {
    key: "usdf", short: "USDF", name: "United States Dressage Federation", sports: "Dressage education, awards and the US Dressage Finals",
    rulebook: { ...at("US Dressage Finals rules", "https://www.usdf.org/usdressagefinals/competitors/rules.asp"), edition: "2026", format: "web" },
    more: [at("USEF Dressage Division (DR) chapter, the competition rules USDF events cite", "https://www.usef.org/forms-pubs/F3p8pgrWgAo/dr-dressage-division")],
    contents: ["US Dressage Finals eligibility and competition rules", "Points to the USEF Dressage Levels Chart and USEF DR rules for competition requirements"],
    searchHint: "dressage USDF",
  },
  {
    key: "fei", short: "FEI", name: "Fédération Equestre Internationale", sports: "International jumping, dressage, eventing, endurance, driving, vaulting, reining",
    rulebook: { ...at("FEI General Regulations and Statutes", "https://inside.fei.org/content/general-regs-statutes"), edition: "General Regulations, 24th edition (updates from Jan 1, 2024)", format: "web" },
    contents: ["Statutes and General Regulations that apply to every FEI discipline", "Discipline rules are published separately on inside.fei.org"],
    searchHint: "FEI",
    medication: {
      kind: "Equine Anti-Doping and Controlled Medication Regulations (EADCMRs)",
      facts: [
        { text: "FEI splits prohibited substances into Banned Substances, which are prohibited at all times, and Controlled Medication, which is prohibited in competition only.", source: at("FEI EADCMRs", "https://inside.fei.org/node/8203665") },
        { text: "The FEI Equine Prohibited Substances List is revised yearly; changes take effect 90 days after publication.", source: at("FEI EADCMRs", "https://inside.fei.org/node/8203665") },
        { text: "FEI publishes a database to help identify which substances are prohibited under its rules.", source: at("FEI prohibited substances database", "https://inside.fei.org/node/4613") },
      ],
      links: [at("FEI EADCMRs", "https://inside.fei.org/node/8203665"), at("FEI prohibited substances database", "https://inside.fei.org/node/4613")],
    },
  },
  {
    key: "nhsra", short: "NHSRA", name: "National High School Rodeo Association", sports: "High school and junior high rodeo",
    rulebook: { ...at("NHSRA 2026-2028 Rules, By-Laws & Constitution (PDF)", "https://nhsra.com/wp-content/uploads/2026/08/NHSRA_Rulebook_3.5x5.875_2026-2028.pdf"), edition: "2026-2028", format: "pdf" },
    contents: ["Constitution and bylaws", "General rules, contestant qualifications, points, officials and rodeo livestock",
      "Event rules: barrel racing, pole bending, breakaway, goat tying, roughstock, steer wrestling, roping, cutting, reined cow horse, queen, shooting",
      "Barrel racing and pole bending pattern diagrams"],
    searchHint: "NHSRA high school rodeo",
    patterns: [at("NHSRA rulebook: barrel racing and pole bending pattern diagrams (PDF)", "https://nhsra.com/wp-content/uploads/2026/08/NHSRA_Rulebook_3.5x5.875_2026-2028.pdf")],
  },
  {
    key: "ipra", short: "IPRA", name: "International Professional Rodeo Association", sports: "Pro rodeo",
    rulebook: { ...at("IPRA rulebook page", "https://www.ipra-rodeo.com/rulebook.php"), edition: "2026, 62nd revised edition", format: "web" },
    contents: ["IPRA rule book", "Event entry and draw protocols"],
    searchHint: "IPRA rodeo",
  },
  {
    key: "bbr", short: "BBR", name: "Better Barrel Races", sports: "Barrel racing (open, youth, senior and 1D-5D divisions at BBR-sanctioned races)",
    rulebook: { ...at("BBR 2026 World Finals Rules & Conditions (PDF)", "https://betterbarrelraces.com/sites/default/files/2026-02/2026%20BBRWF%20Rules%20%26%20Conditions.pdf"), edition: "2026 World Finals", format: "pdf" },
    contents: ["Rules and conditions for the 2026 BBR World Finals", "Other BBR races: conditions are on each race's flyer"],
    searchHint: "BBR barrel better barrel races",
  },
  {
    key: "ushja", short: "USHJA", name: "United States Hunter Jumper Association", sports: "Hunters, jumpers and hunter seat equitation",
    rulebook: { ...at("USHJA Rules and Proposals", "https://www.ushja.org/competition/rules-and-proposals/overview"), edition: "2026", format: "web" },
    more: [
      at("USEF Hunter Division (HU) chapter", "https://www.usef.org/forms-pubs/kW5W4HBsXe4/hu-hunter-division"),
      at("USEF Jumper Division (JP) chapter", "https://www.usef.org/forms-pubs/zDZXGvqBOTk/jp-jumper-division"),
      at("USEF Equitation Division (EQ) chapter", "https://www.usef.org/forms-pubs/XdvTAt99tBw/eq-equitation-division"),
      at("USHJA Know Before You Show (upcoming rule changes)", "https://www.ushja.org/competition/rules-and-proposals/upcoming-rules"),
    ],
    contents: ["USHJA has no rulebook of its own: hunter, jumper and equitation classes run under the USEF HU, JP and EQ chapters (linked here)",
      "Rule change proposals, the rule change process and voting calendar", "Know Before You Show: rules coming into effect", "Microchipping rules and FAQs"],
    searchHint: "USHJA hunter jumper equitation",
  },
  {
    key: "nsba", short: "NSBA", name: "National Snaffle Bit Association", sports: "Western pleasure, all-around and hunter under saddle shows, plus NSBA hunter/jumper",
    rulebook: { ...at("NSBA rulebook page (2026 and 2027 NSBA Rulebook PDFs)", "https://nsba.com/rulebook"), edition: "2026 (2027 also posted)", format: "web" },
    contents: ["2026 NSBA Rulebook (PDF)", "2026 NSBA Rule Changes (PDF)", "2027 NSBA Rulebook and 2027 Rule Changes (PDFs)"],
    searchHint: "NSBA snaffle bit western pleasure",
  },
  {
    key: "aphc", short: "ApHC", name: "Appaloosa Horse Club", sports: "Appaloosa shows, racing, trail and distance, and registration",
    rulebook: { ...at("Official 2026 Handbook of the Appaloosa Horse Club", "https://www.appaloosa.com/handbook"), edition: "2026", format: "web" },
    more: [at("ApHC Regional Club Handbook", "https://www.appaloosa.com/regional-club-handbook")],
    contents: ["Official 2026 ApHC Handbook (PDF linked on the page)"],
    searchHint: "ApHC Appaloosa",
  },
  {
    key: "aha", short: "AHA", name: "Arabian Horse Association", sports: "Arabian, Half-Arabian and Anglo-Arabian shows, distance riding, racing and registration",
    rulebook: { ...at("AHA Handbook, full handbook, all chapters (PDF)", "https://www.arabianhorses.org/export/content.export/aha-docs/AHAHANDBOOK.pdf"), edition: "Last updated June 9, 2026", format: "pdf" },
    more: [at("AHA Handbook page, chapter by chapter", "https://www.arabianhorses.org/membership/handbook.html")],
    contents: ["Ch. 1-2: Articles of incorporation and bylaws", "Ch. 3: Code of ethics and sportsmanship (EPRB)", "Ch. 4: Delinquent payments and suspensions",
      "Ch. 5: Committee rules and procedures", "Ch. 6: Arabian Recreational Riding Program", "Ch. 7: Membership and regional map", "Ch. 8: Annual convention",
      "Chapters 9 and up: listed on the handbook page"],
    searchHint: "AHA Arabian",
  },
];

// Associations we looked for and could not link (no free rulebook found online on CHECKED). Shown so members know.
export const NOT_LISTED: { short: string; name: string; why: string }[] = [
  { short: "BFA", name: "Barrel Futurities of America", why: "We couldn't find its rules published free online. Ask in chat or check with the BFA office." },
  { short: "PtHA", name: "Pinto Horse Association of America", why: "Its website (pinto.org) wasn't answering when we checked (Dec 16, 2026: secure connection failed), so we couldn't confirm a rulebook link. We'll add it once it loads." },
];

export function findAssociation(key: string) {
  return ASSOCIATIONS.find((a) => a.key === key.toLowerCase()) ?? null;
}

export function domainOf(url: string) {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; }
}

export function checkedLabel(iso: string) {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}
