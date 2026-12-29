// Test copy only, never merged. One reader for any paper: a paper is described here by its title and its fields, and nothing else in the reader knows what kind of paper it is.
export type Box = { x0: number; y0: number; x1: number; y1: number };
export type Word = Box & { text: string };
export type Part = { text: string; x0: number; x1: number; words?: Word[] };
export type Line = { text: string; parts?: Part[]; box?: Box; /** How tall one row of letters is, when the box holds more than one. */ letter?: number };
/** One pass of the plain text reader (no AI) over the whole paper. */
export type Printed = Line[];

export type Field = {
  key: string;
  type: "date" | "choice" | "text" | "number";
  /** For the AI: which words to copy, in plain words. */
  ask: string;
  /** The words printed beside or above the value, and those that mean another value. Lower case, no accents. */
  label: RegExp; notLabel?: RegExp;
  /** What the label looks like with no date or number after it, when `label` is too wide for that. Used only to say a thing is NOT printed. */
  alone?: RegExp;
  /** Not on every paper. Left out only when no such label is printed. */
  optional?: boolean;
  /** choice: the words it can be, also used for tick boxes. */
  choices?: { value: string; word: RegExp; shown: string }[];
  /** choice: what the printed words mean; "" when they settle nothing. Without it, the one choice that is printed. */
  means?: (words: string) => string;
  /** choice: a value that is not believed while the page also says this one. */
  notWhile?: { value: string; alsoSays: string; /** Sentences that only talk about that value, such as "if positive". */ onlyTalk?: RegExp; /** Words that open the value again. One pass that reads one of them is enough. */ unsettles: RegExp };
};
export type Paper = {
  id: string; name: string;
  /** The paper's title. Only these words, and little else on that line. */
  title: RegExp; titleWords: RegExp;
  /** Titles of papers that mention this one. */
  notPaper?: RegExp;
  /** Labels of values nobody asks for, so they aren't read as part of the value before them. */
  otherLabels?: RegExp;
  fields: Field[];
};
