import type { AnswerEvent } from "./answer-event";

/** An answer sent in one piece, for the partner API and the weekly answer test: the same checked events, collected. */
export async function wholeAnswer(events: AsyncIterable<AnswerEvent>) {
  let text = "", model = "", unfinished = false;
  for await (const ev of events) {
    if (ev.type === "step") text = ""; // what came before was only thinking out loud
    else if (ev.type === "text") text += ev.text;
    else if (ev.type === "done") ({ model, unfinished } = ev);
  }
  return { text, model, unfinished };
}
