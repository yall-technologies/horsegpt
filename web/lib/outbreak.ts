// Outbreak alerts: which states are "near", what each disease is, and how to say when an alert was last checked.
// We never make up alerts. An alert only shows if an admin copied it from a public report and saved its link.
// Pure, so the page and the tests share it.

export type Src = { label: string; href: string; checked: string };

/** States that share a border (a state with no neighbors by land has an empty list). Plain geography. */
export const NEIGHBORS: Record<string, string[]> = {
  AL: ["FL", "GA", "MS", "TN"], AK: [], AZ: ["CA", "CO", "NM", "NV", "UT"], AR: ["LA", "MO", "MS", "OK", "TN", "TX"],
  CA: ["AZ", "NV", "OR"], CO: ["AZ", "KS", "NE", "NM", "OK", "UT", "WY"], CT: ["MA", "NY", "RI"], DE: ["MD", "NJ", "PA"], DC: ["MD", "VA"],
  FL: ["AL", "GA"], GA: ["AL", "FL", "NC", "SC", "TN"], HI: [], ID: ["MT", "NV", "OR", "UT", "WA", "WY"], IL: ["IN", "IA", "KY", "MO", "WI"],
  IN: ["IL", "KY", "MI", "OH"], IA: ["IL", "MN", "MO", "NE", "SD", "WI"], KS: ["CO", "MO", "NE", "OK"], KY: ["IL", "IN", "MO", "OH", "TN", "VA", "WV"],
  LA: ["AR", "MS", "TX"], ME: ["NH"], MD: ["DC", "DE", "PA", "VA", "WV"], MA: ["CT", "NH", "NY", "RI", "VT"], MI: ["IN", "OH", "WI"],
  MN: ["IA", "ND", "SD", "WI"], MS: ["AL", "AR", "LA", "TN"], MO: ["AR", "IL", "IA", "KS", "KY", "NE", "OK", "TN"], MT: ["ID", "ND", "SD", "WY"],
  NE: ["CO", "IA", "KS", "MO", "SD", "WY"], NV: ["AZ", "CA", "ID", "OR", "UT"], NH: ["MA", "ME", "VT"], NJ: ["DE", "NY", "PA"],
  NM: ["AZ", "CO", "OK", "TX", "UT"], NY: ["CT", "MA", "NJ", "PA", "VT"], NC: ["GA", "SC", "TN", "VA"], ND: ["MN", "MT", "SD"],
  OH: ["IN", "KY", "MI", "PA", "WV"], OK: ["AR", "CO", "KS", "MO", "NM", "TX"], OR: ["CA", "ID", "NV", "WA"], PA: ["DE", "MD", "NJ", "NY", "OH", "WV"],
  RI: ["CT", "MA"], SC: ["GA", "NC"], SD: ["IA", "MN", "MT", "ND", "NE", "WY"], TN: ["AL", "AR", "GA", "KY", "MS", "MO", "NC", "VA"],
  TX: ["AR", "LA", "NM", "OK"], UT: ["AZ", "CO", "ID", "NM", "NV", "WY"], VT: ["MA", "NH", "NY"], VA: ["DC", "KY", "MD", "NC", "TN", "WV"],
  WA: ["ID", "OR"], WV: ["KY", "MD", "OH", "PA", "VA"], WI: ["IL", "IA", "MI", "MN"], WY: ["CO", "ID", "MT", "NE", "SD", "UT"],
};

/** The state and the states next to it, state first. */
export function statesNear(state: string, withNeighbors = true): string[] {
  const s = state.toUpperCase();
  return withNeighbors ? [s, ...(NEIGHBORS[s] ?? [])] : [s];
}

export type AlertView = { id: string; disease: string; state: string; county: string | null; reportedOn: string; title: string; sourceName: string; sourceUrl: string; addedOn: string | null; lat?: number | null; lng?: number | null };

/** Newest report first, own state before neighbors on the same day. */
export function sortAlerts(a: AlertView[], home: string): AlertView[] {
  return [...a].sort((x, y) => y.reportedOn.localeCompare(x.reportedOn) || Number(y.state === home) - Number(x.state === home) || x.title.localeCompare(y.title));
}
/** Only alerts for one disease (case does not matter). An empty name keeps all. */
export function forDisease(a: AlertView[], disease: string): AlertView[] {
  const d = disease.trim().toLowerCase();
  return d ? a.filter((x) => x.disease.toLowerCase().includes(d)) : a;
}
/** The latest day any alert was copied in from its source. Null if there are none. */
export function lastChecked(a: AlertView[]): string | null {
  const days = a.map((x) => x.addedOn).filter((d): d is string => !!d).sort();
  return days.length ? (days[days.length - 1] ?? "") : null;
}
/** Plain words for "last checked" on one alert. */
export function checkedWords(a: Pick<AlertView, "addedOn" | "sourceName">): string {
  return a.addedOn ? `Last checked ${a.addedOn}: copied from ${a.sourceName} by a HorseGPT admin on that day.` : `Source: ${a.sourceName}. The day we last checked it is not on file.`;
}

const EDCC: Src = { label: "Equine Disease Communication Center (EDCC)", href: "https://equinediseasecc.org/", checked: "checked 2026-12-16" };
const APHIS_EQ: Src = { label: "USDA APHIS: equine diseases", href: "https://www.aphis.usda.gov/livestock-poultry-disease/equine", checked: "checked 2026-12-16" };

export type Disease = {
  slug: string; name: string; also?: string; signs: string[]; spread: string[]; vaccine: string[]; quarantine: string[]; travel: string[]; vetNow: string; sources: Src[]; gaps?: string;
};
export const TRAVEL_NOTE = "Each state sets its own rules for horses coming in, and rules change during outbreaks. Before you haul, check the destination state's animal health office and the event's rules. A recent health certificate and a negative EIA (Coggins) test are commonly asked for. We don't list each state's rules here.";

export const DISEASES: Disease[] = [
  {
    slug: "strangles", name: "Strangles", also: "Streptococcus equi",
    signs: ["Fever, swollen lymph nodes under the jaw and throat, and thick pus from the nose."],
    spread: ["By direct contact or shared equipment. Nearly all horses exposed that are not immune will get it.", "About 1 in 10 horses that recover become long-term carriers."],
    vaccine: ["Vaccination may help prevent the disease but is not recommended during an outbreak. Strangles is a risk-based vaccine in the AAEP guidelines."],
    quarantine: ["Isolate any horse with signs and handle it last, with its own bucket, gear and gloves.", "Careful management of new arrivals is the AAEP's control plan. Your vet sets the dates and the tests."],
    travel: ["Keep the sick horse and its barn home until your vet clears it."],
    vetNow: "Call your vet for a fever with a swollen jaw or a nasal discharge, before you load or mix the horse with others.",
    sources: [{ label: "AAEP: Streptococcus equi (strangles) infectious disease guidelines", href: "https://aaep.org/resource/streptococcus-equi-infectious-disease-guidelines/", checked: "summary page checked 2026-12-16" }, EDCC],
    gaps: "We don't have a trusted number for how long strangles takes to show, or how long to keep a horse apart. Ask your vet.",
  },
  {
    slug: "ehv-1", name: "EHV-1 and EHM (equine herpesvirus)", also: "Equine herpesvirus myeloencephalopathy",
    signs: ["Fever above 101.5 °F, often in two waves: 1 to 2 days after exposure and again at 6 to 7 days.", "Nervous signs, often after the fever: a wobbly hind end, dribbling urine, a horse that goes down."],
    spread: ["Breathed in as droplets, or by contact with nose and mouth fluids. Aborted foals and membranes spread it too.", "The virus can last on gear and in the barn for days, up to several weeks.", "Horses can shed for 7 to 10 days or more. Recovered horses can shed again for life."],
    vaccine: ["No vaccine is licensed to prevent the neurologic form (EHM). Some vaccines may cut shedding."],
    quarantine: ["A confirmed EHM case: isolate right away and quarantine the barn for at least 28 days, taking temperatures at least twice a day. A new fever or case restarts the 28 days.", "Horses with only respiratory signs may need 14 to 28 days after signs end before they are released.", "Take temperatures twice a day on exposed horses."],
    travel: ["Don't haul exposed or sick horses. Events often close during an outbreak."],
    vetNow: "Call your vet now for a fever above 101.5 °F with any stumbling or dribbling urine, or if another horse at your barn tests positive.",
    sources: [{ label: "AAEP: EHV-1 and EHV-4 infectious disease guidelines (PDF)", href: "https://aaep.org/wp-content/uploads/2021/02/Equine-Herpesvirus-EHV-1-and-EHV-4-Guidelines-final.pdf", checked: "checked 2026-12-16" }, { label: "USDA APHIS: equine herpesvirus", href: "https://www.aphis.usda.gov/livestock-poultry-disease/equine/herpesvirus", checked: "for more reading; not checked against this page" }, EDCC],
  },
  {
    slug: "eia", name: "Equine infectious anemia (EIA)", also: "swamp fever; found with a Coggins test",
    signs: ["Many infected horses show nothing. Others get fever, poor appetite, anemia, swollen legs, nosebleeds, jaundice or sudden death."],
    spread: ["Biting flies, and more often now, reused needles, syringes, contaminated multi-dose vials and dental tools.", "A horse can take 60 days or more to test positive."],
    vaccine: ["There is no treatment and no vaccine."],
    quarantine: ["Move a suspect horse at least 200 yards from other horses on your property and call your vet.", "A positive horse is a carrier for life and must be permanently isolated and quarantined or euthanized, under your state's rules."],
    travel: ["APHIS recommends a yearly Coggins test; most events and many states ask for a recent negative test."],
    vetNow: "Call your vet for fever with weight loss, weakness or swelling, and to get a Coggins test before you haul.",
    sources: [{ label: "USDA APHIS: equine infectious anemia", href: "https://www.aphis.usda.gov/livestock-poultry-disease/equine/infectious-anemia", checked: "checked 2026-12-16" }, { label: "AAEP: equine infectious anemia", href: "https://aaep.org/resource/equine-infectious-anemia/", checked: "checked 2026-12-16" }, EDCC],
  },
  {
    slug: "west-nile", name: "West Nile virus (WNV)",
    signs: ["Wobbly hind legs, muscle twitching, fever, and changes in behavior."],
    spread: ["Mosquitoes carry it from wild birds to horses. It does not pass from horse to horse."],
    vaccine: ["WNV is a core vaccine. First-time horses get two doses 4 to 6 weeks apart, then a booster at least every year. Some vets booster every 6 months where mosquitoes live all year."],
    quarantine: ["Not contagious between horses, so no quarantine for others. Cut standing water and use fly control."],
    travel: ["We haven't checked travel limits for this disease. Ask the state animal health office, and check the event's rules."],
    vetNow: "Call your vet now for any stumbling, twitching or fever with a nervous sign. A horse that goes down has a poor outlook.",
    sources: [{ label: "AAEP: West Nile virus in horses, prevent the preventable", href: "https://aaep.org/post/west-nile-virus-in-horses-prevent-the-preventable/", checked: "checked 2026-12-16" }, { label: "AAEP vaccination guidelines (core vaccines)", href: "https://aaep.org/resource/vaccination-guidelines/", checked: "checked 2026-12-16" }, EDCC],
  },
  {
    slug: "eee", name: "Eastern equine encephalitis (EEE)",
    signs: ["Fever of 102.5 to 104.5 °F, depression and loss of appetite, then nervous signs: tremors, stumbling, circling, seizures."],
    spread: ["By mosquitoes that have fed on infected birds. Horses are dead-end hosts: horse-to-horse and horse-to-person spread does not occur.", "Signs show 5 to 14 days after the bite."],
    vaccine: ["EEE is a core vaccine (with Western encephalitis, tetanus, West Nile and rabies). Unvaccinated horses can die: more than 9 in 10 in some reports."],
    quarantine: ["Not contagious between horses. Cut mosquito breeding and stable at dusk."],
    travel: ["We haven't checked travel limits for this disease. Ask the state animal health office, and check the event's rules."],
    vetNow: "Call your vet now for fever with any nervous sign. Death often comes in 2 to 3 days.",
    sources: [{ label: "AAEP: eastern equine encephalomyelitis guidelines (PDF)", href: "https://aaep.org/wp-content/uploads/2024/02/EEE_DZ_Guidelines_Final_2023.pdf", checked: "checked 2026-12-16" }, EDCC],
  },
  {
    slug: "vesicular-stomatitis", name: "Vesicular stomatitis",
    signs: ["Signs show 2 to 8 days after exposure: drooling, blisters around the mouth, nose, sheath, ears and coronet band, fever, and not wanting to eat or drink. It can also cause lameness."],
    spread: ["Mostly by biting flies and midges. It is seen in the warmer months, often along waterways. It can pass to other livestock and to people."],
    vaccine: ["No vaccine is approved for horses."],
    quarantine: ["State animal health officials quarantine the farm. Isolate new horses before they join the herd, and keep sick horses apart."],
    travel: ["Outbreaks can limit the movement of animals and trade. APHIS posts situation reports during an outbreak. Check them before you haul."],
    vetNow: "Call your vet right away for mouth blisters. It is reportable, and it looks like other diseases.",
    sources: [{ label: "USDA APHIS: vesicular stomatitis", href: "https://www.aphis.usda.gov/livestock-poultry-disease/cattle/vesicular-stomatitis", checked: "checked 2026-12-16" }, EDCC],
  },
  {
    slug: "influenza", name: "Equine influenza",
    signs: ["Mostly breathing signs, with fever, swollen lymph nodes and swelling in the legs."],
    spread: ["It spreads fast through groups of horses by coughing droplets and shared gear."],
    vaccine: ["A risk-based vaccine. A horse that had it before: once a year, or every 6 months at high risk. Unvaccinated adults need a 2 or 3 dose series 3 to 4 weeks apart (shot form) or a single nose dose. Mares: a dose 4 to 6 weeks before foaling."],
    quarantine: ["Isolate sick horses and ask your vet how long."],
    travel: ["USEF-licensed shows ask for proof of a flu shot in the last 6 months. Other events set their own rules, so check before you haul."],
    vetNow: "Call your vet for a fever with a cough or runny nose, and before you haul.",
    sources: [{ label: "AAEP: equine influenza vaccination guidelines", href: "https://aaep.org/resource/equine-influenza-vaccination-guidelines/", checked: "checked 2026-12-16" }, { label: "USEF: equine vaccination rule", href: "https://usef.org/media/press-releases/13335_usef-equine-vaccination-rule", checked: "checked 2026-12-26" }, EDCC],
    gaps: "We don't have a trusted number for how long flu takes to show, or how long to keep a horse apart. Ask your vet.",
  },
  {
    slug: "rabies", name: "Rabies",
    signs: ["Early signs are easy to miss: nervous, weak or odd behavior. A horse may become agitated, roll like it has colic, bite and strike, or have trouble swallowing, drool and have a drooping jaw."],
    spread: ["By the bite of an infected animal. Signs can take days or months to show."],
    vaccine: ["Rabies is a core vaccine. Adults usually get a yearly booster; your vet sets the schedule."],
    quarantine: ["Rabies is almost always fatal once signs show. Don't touch the mouth without gloves. A horse that bites a person is usually watched for 10 days. If it gets sick, it is euthanized and tested. Report bites to your doctor and the health department."],
    travel: ["Ask your vet about the rules for any horse that bit or was bitten by a wild animal."],
    vetNow: "Call your vet now for sudden nervous signs and wear gloves around the mouth. Tell anyone who was bitten or exposed to saliva to call a doctor.",
    sources: [{ label: "Merck Veterinary Manual (pet owner): rabies in horses", href: "https://www.merckvetmanual.com/horse-owners/brain,-spinal-cord,-and-nerve-disorders-of-horses/rabies-in-horses", checked: "checked 2026-12-16" }, { label: "AAEP: rabies vaccination guidelines", href: "https://aaep.org/resource/rabies-vaccination-guidelines/", checked: "for more reading; not checked against this page" }, EDCC],
  },
  {
    slug: "piroplasmosis", name: "Equine piroplasmosis", also: "found by a blood test",
    signs: ["Mild: less appetite, weakness, tires easily. Severe: fever, anemia, jaundice, weight loss, fast breathing, a swollen belly, colic or sudden death. Signs can take 10 to 30 days to show."],
    spread: ["Ticks, and blood on needles, syringes, IV sets and shared multi-dose vials. Rarely from mare to foal. Survivors are usually carriers for life."],
    vaccine: ["There is no vaccine. Prevention is new needles for every horse, licensed blood products and tick control."],
    quarantine: ["Report suspected cases to the state and APHIS. Your vet and the state animal health office set the rules."],
    travel: ["Horses imported into the US need a negative test. Positive horses may enter only under special arrangements."],
    vetNow: "Call your vet for fever, pale or yellow gums, and weight loss, especially in a horse that came from outside the US.",
    sources: [{ label: "USDA APHIS: piroplasmosis in equines", href: "https://www.aphis.usda.gov/livestock-poultry-disease/equine/piroplasmosis", checked: "checked 2026-12-16" }, EDCC],
  },
];
export const diseaseBySlug = (slug: string) => DISEASES.find((d) => d.slug === slug) ?? null;
/** Match an alert's free-text disease name to one of our info pages (null if none matches). */
export function diseaseForAlert(name: string): Disease | null {
  const n = name.toLowerCase();
  const rules: [RegExp, string][] = [[/strangles|equi\b/, "strangles"], [/ehv|herpes|ehm|rhino/, "ehv-1"], [/eia|infectious anemia|coggins/, "eia"], [/west nile|wnv/, "west-nile"],
    [/eee|eastern equine|encephal/, "eee"], [/vesicular|vsv/, "vesicular-stomatitis"], [/influenza|flu\b/, "influenza"], [/rabies/, "rabies"], [/piroplas/, "piroplasmosis"]];
  const hit = rules.find(([re]) => re.test(n));
  return hit ? diseaseBySlug(hit[1]) : null;
}

export const FEED_DECISION = {
  built: false,
  words: "Alerts don't arrive by themselves. Add each one by hand from a public report and save its link. The Equine Disease Communication Center (EDCC) doesn't say its alerts may be copied in bulk, so ask it for written permission or a data feed first.",
  sources: [{ label: "EDCC frequently asked questions", href: "https://equinediseasecc.org/faq" }, { label: "EDCC privacy policy", href: "https://equinediseasecc.org/privacy-policy" }] as { label: string; href: string }[],
};
export const ALERT_SOURCES = [EDCC, APHIS_EQ];
