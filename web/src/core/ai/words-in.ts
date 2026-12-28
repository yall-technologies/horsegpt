/** Text as plain lower-case words: no punctuation, and a line break inside a lookup's JSON is not a letter. */
export const plain = (text: string) => text.toLowerCase().replace(/\\[nrt]/g, " ").split(/[^\p{L}\d]+/u).filter(Boolean);
/** A word list from Admin, with a comma between the words, each made plain. */
export const wordList = (setting: string) => setting.split(",").map((w) => plain(w).join(" ")).filter(Boolean);
