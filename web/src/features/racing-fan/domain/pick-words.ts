/** The words on the pick form, in plain English. They sit above the glossary's own racing words.
 *  `es` is the word itself in Spanish: the site-wide Spanish list reads "Place" as a location and "Show" as a button, so the racing meaning is set here. */
export const PICK_WORDS = [
  { term: "Win", es: "Ganador", meaning: "The horse finishes first." },
  { term: "Place", es: "Primero o segundo", meaning: "The horse finishes first or second." },
  { term: "Show", es: "Entre los tres", meaning: "The horse finishes first, second or third." },
  { term: "Exacta", es: "Orden exacto", meaning: "You name the first two horses in the right order." },
  { term: "Scratch", es: "Retirado", meaning: "The horse is taken out before the race and won't run." },
] as const;
/** A form label in Spanish when it is one of these words, or undefined. */
export const pickWordEs = (term: string): string | undefined => PICK_WORDS.find((w) => w.term === term)?.es;
