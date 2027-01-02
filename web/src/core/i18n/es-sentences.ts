// Spanish for sentences that hold a number, a date or a name, which the word list (es-ui.json) can't hold whole.
// The number, name or medicine is kept as it was written. Pure, unit-tested in tests/unit/es-sentences.test.mjs.
const MONTHS: Record<string, string> = { Jan: "ene", Feb: "feb", Mar: "mar", Apr: "abr", May: "may", Jun: "jun", Jul: "jul", Aug: "ago", Sep: "sept", Oct: "oct", Nov: "nov", Dec: "dic" };
const DAY = `(?:${Object.keys(MONTHS).join("|")}) \\d{1,2}(?:, \\d{4})?`;
/** "Dec 1, 2027" is "1 dic 2027". */
const day = (said: string) => { const [month = "", date = "", year] = said.replace(",", "").split(" "); return [date, MONTHS[month] ?? month, year].filter(Boolean).join(" "); };

// Admin's starting groups of medicines that don't go together. A group Admin adds stays as Admin wrote it.
const GROUPS: Record<string, string> = { "pain and swelling medicines (nsaids)": "medicinas para el dolor y la hinchazón (AINE)", "calming medicines": "medicinas para calmar", steroids: "esteroides" };
const DUE: Record<string, string> = { Due: "Toca el", Expires: "Vence el", Until: "Hasta el" };
const often = (n: string, unit: string) => `cada ${n} ${unit === "hours" ? "horas" : "días"}`;

// The four feet as the lists on the same page name them (es-ui.json), and what a foot check says about each.
const FEET: Record<string, string> = { "Left front": "Mano izquierda", "Right front": "Mano derecha", "Left hind": "Pata izquierda", "Right hind": "Pata derecha" };
const FEET_SAY: Record<string, string> = {
  "pounding pulse. Call your vet now.": "pulso muy fuerte. Llama a tu veterinario ahora.", "hot hoof. Call your vet now.": "casco caliente. Llama a tu veterinario ahora.",
  "still stronger or warmer than normal after yesterday. Call your vet today.": "sigue más fuerte o más caliente de lo normal después de ayer. Llama a tu veterinario hoy.",
  "a bit stronger or warmer. Check again in a few hours and tomorrow.": "un poco más fuerte o más caliente. Vuelve a revisar en unas horas y mañana.",
};

const SAVED: Record<string, string> = { Vitals: "Signos vitales guardados", "Laminitis check": "Revisión de laminitis guardada", "Foot check": "Revisión de cascos guardada" };

/** One medicine's name: never runs on into the next warning. */
const ONE = "(?:(?!Already on ).)+?";

type Rule = [RegExp, (...said: string[]) => string];
const rule = (source: string, say: (...said: string[]) => string, flags = ""): Rule => [new RegExp(source, flags), (_all, ...said) => say(...said)];
const RULES: Rule[] = [
  rule(`^(${DAY})$`, day),
  rule("^Day (\\d+) of (\\d+)$", (n, all) => `Día ${n} de ${all}`),
  rule("^(One temperature|(\\d+) temperatures) over ([\\d.]+) °F\\. Keep (.+) apart from other horses and call your vet\\.$",
    (_said, n, high, name) => `${n ? `${n} temperaturas` : "Una temperatura"} de más de ${high} °F. Mantén a ${name} lejos de los otros caballos y llama a tu veterinario.`),
  rule(`^(\\d+) temperatures? so far\\. Last: ([\\d.]+) °F on (${DAY})\\.$`, (n, temp, on) => `${n} temperatura${n === "1" ? "" : "s"} hasta ahora. Última: ${temp} °F el ${day(on ?? "")}.`),
  rule(`^From what was saved on (${DAY})\\.$`, (on) => `De lo que se guardó el ${day(on ?? "")}.`),
  rule("^A later check that day was better\\. Call your vet anyway: it can turn bad again\\.$", () => "Una revisión más tarde ese día salió mejor. Llama a tu veterinario de todos modos: puede volver a empeorar."),
  rule("^(Pulse|Breathing) (\\d+): Well (above|below) normal for (?:pulse|breathing) \\(([\\d.]+) to ([\\d.]+)\\)\\. Call your vet now\\.$",
    (what, n, way, low, high) => `${what === "Pulse" ? "Pulso" : "Respiración"} ${n}: Muy por ${way === "above" ? "encima" : "debajo"} de lo normal para ${what === "Pulse" ? "el pulso" : "la respiración"} (${low} a ${high}). Llama a tu veterinario ahora.`),
  rule(`^From the latest check \\((${DAY})\\)$`, (on) => `De la última revisión (${day(on ?? "")})`),
  rule(`^Latest check \\((${DAY})\\):$`, (on) => `Última revisión (${day(on ?? "")}):`),
  rule(`^Not checked again since (${DAY})$`, (on) => `Sin volver a revisar desde el ${day(on ?? "")}`),
  rule(`^(${Object.keys(FEET).join("|")}): (${Object.keys(FEET_SAY).map((s) => s.replace(/\./g, "\\.")).join("|")})$`, (foot, said) => `${FEET[foot ?? ""]}: ${FEET_SAY[said ?? ""]}`),
  // the health home page's "needs you" lines (features/horse-health/domain/needs-you.ts)
  rule("^(.+): call your vet$", (horse) => `${horse}: llama a tu veterinario`),
  rule("^(.+): positive Coggins test$", (horse) => `${horse}: prueba de Coggins positiva`),
  rule(`^The test on (${DAY}) was positive\\. This horse can't travel or show\\. Call your vet now and your state's animal health office\\.$`, (on) => `La prueba del ${day(on ?? "")} salió positiva. Este caballo no puede viajar ni competir. Llama a tu veterinario ahora y a la oficina estatal de salud animal.`),
  rule(`^(Vitals|Laminitis check|Foot check) saved on (${DAY})\\.$`, (what, on) => `${SAVED[what ?? ""]} el ${day(on ?? "")}.`),
  rule(`^(.+): (\\d+) more days? \\(clear on (${DAY})\\)\\.$`, (drug, n, on) => `${drug}: ${n === "1" ? "falta 1 día" : `faltan ${n} días`} (libre el ${day(on ?? "")}).`),
  // a Coggins just saved that says positive (lib/coggins-saved.ts)
  rule(`^Saved: (.+)'s Coggins, tested (${DAY})\\.$`, (horse, on) => `Se guardó: Coggins de ${horse}, prueba del ${day(on ?? "")}.`),
  rule("^It reads POSITIVE: call your vet now; a positive horse can't travel or show\\.$", () => "Dice POSITIVO: llama a tu veterinario ahora; un caballo positivo no puede viajar ni competir."),
  rule("^Look at the paper\\. If this was saved wrong, take that record off\\.$", () => "Mira el papel. Si esto se guardó mal, quita ese registro."),
  rule(`^Next one is on the calendar for (${DAY})\\.$`, (on) => `La próxima está en el calendario para el ${day(on ?? "")}.`),
  rule(`^Ends (${DAY})\\.$`, (on) => `Termina el ${day(on ?? "")}.`),
  rule(`^(Due|Expires|Until) (${DAY})(?:; Expires (${DAY}))?$`, (word, on, end) => `${DUE[word ?? ""]} ${day(on ?? "")}${end ? `; ${DUE.Expires} ${day(end)}` : ""}`),
  rule("^(.+, )?once a day$", (before) => `${before ?? ""}una vez al día`),
  rule("^(.+, )?every (\\d+) (hours|days)$", (before, n, unit) => `${before ?? ""}${often(n ?? "", unit ?? "")}`),
  rule("^(\\d+) readings(?:\\. (In|Outside) the usual range for a resting adult horse\\.)?$", (n, where) => `${n} lecturas${where ? `. ${where === "In" ? "Dentro" : "Fuera"} de lo normal para un caballo adulto en reposo.` : ""}`),
  // the medicine warnings arrive several in a row, each with its horse's name in front
  rule("^(.+?) already gave (.+?) at (\\d{1,2}:\\d{2} [AP]M)\\. Giving it again now doubles the dose\\. Ask your vet if you aren't sure\\.$",
    (who, drug, at) => `${who === "Somebody" ? "Alguien" : who} ya dio ${drug} a las ${at}. Darlo otra vez ahora duplica la dosis. Pregúntale a tu veterinario si no estás seguro.`),
  rule(`Already on (${ONE}), (on a plan that isn't finished|given in the last two days)\\. Starting it again doubles the dose\\.`,
    (drug, since) => `Ya toma ${drug}, ${since === "given in the last two days" ? "dado en los últimos dos días" : "en un plan que no ha terminado"}. Empezarlo otra vez duplica la dosis.`, "g"),
  rule(`Already on (${ONE}) \\((${Object.keys(GROUPS).map((g) => g.replace(/[()]/g, "\\$&")).join("|")})\\)\\.`, (drug, group) => `Ya toma ${drug} (${GROUPS[group ?? ""]}).`, "g"),
  rule("Two of these at once can hurt the stomach, gut and kidneys\\. Ask your vet before giving both\\.", () => "Dos de estas a la vez pueden dañar el estómago, el intestino y los riñones. Pregúntale a tu veterinario antes de dar las dos.", "g"),
  rule("Two of these at once can lower a horse's blood pressure too far\\. Ask your vet before giving both\\.", () => "Dos de estas a la vez pueden bajar demasiado la presión del caballo. Pregúntale a tu veterinario antes de dar las dos.", "g"),
  rule("Two steroids at once raise the risk of founder\\. Ask your vet before giving both\\.", () => "Dos esteroides a la vez aumentan el riesgo de laminitis. Pregúntale a tu veterinario antes de dar los dos.", "g"),
  rule("We couldn't check what was given lately\\. Ask whoever else looks after this horse before you save\\.", () => "No pudimos revisar lo que se dio hace poco. Pregunta a quien más cuida a este caballo antes de guardar.", "g"),
  rule("The medicine list didn't load, so we couldn't check for medicines that don't go together\\. Ask your vet before you save\\.", () => "La lista de medicinas no se cargó, así que no pudimos revisar si hay medicinas que no van juntas. Pregúntale a tu veterinario antes de guardar.", "g"),
];

/** The Spanish for one of these sentences, or null when it isn't one of them. */
export function spanishSentence(said: string): string | null {
  const es = RULES.reduce((text, [find, say]) => text.replace(find, say), said);
  return es === said ? null : es;
}
