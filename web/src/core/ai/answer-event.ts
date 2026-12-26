export type AnswerEvent =
  | { type: "step" } // a new model step starts: text from earlier steps was only thinking out loud
  | { type: "text"; text: string }
  | { type: "tool"; name: string }
  | { type: "tool-done"; name: string }
  // unfinished: time or room ran out in the middle, so the text is not the whole answer
  | { type: "done"; model: string; modelLabel: string; unfinished: boolean };
