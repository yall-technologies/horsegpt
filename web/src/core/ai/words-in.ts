/** Text as plain lower-case words: no punctuation, and a line break inside a lookup's JSON is not a letter. */
export const plain = (text: string) => text.toLowerCase().replace(/\\[nrt]/g, " ").split(/[^\p{L}\d]+/u).filter(Boolean);
