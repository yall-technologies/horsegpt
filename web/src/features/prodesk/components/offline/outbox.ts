// Sends what is waiting, one at a time. An item leaves the phone only when the server saved it or refused it for good.
import { markStop } from "../../actions/mark-stop";
import { saveVisit } from "../../actions/save-visit";
import { sortStops } from "../../actions/sort-stops";
import type { Answer, Waiting } from "../../domain/visit-item";
import { add, list, queueKey, remove } from "./queue";

export const CHANGED = "horsegpt:pro-waiting";
const LATER: Answer = { state: "later", message: "Saved on this phone. It sends when you have signal." };
export type Refused = { item: Waiting; message: string };

let refused: readonly Refused[] = [];
export const refusedNow = (): readonly Refused[] => refused;
const tell = () => window.dispatchEvent(new Event(CHANGED));
export function dismiss(id: string) {
  refused = refused.filter((r) => r.item.id !== id);
  tell();
}

async function post(item: Waiting): Promise<Answer> {
  if (!navigator.onLine) return LATER;
  try {
    const a = item.kind === "visit" ? await saveVisit(item) : item.kind === "stop" ? await markStop(item) : await sortStops(item);
    return a.state === "later" ? LATER : a;
  } catch {
    return LATER;
  }
}

const answers = new Map<string, Answer>();
const stamp = (item: Waiting) => `${item.id}@${item.at}`;
let line: Promise<void> = Promise.resolve();

async function run(member: string) {
  const key = queueKey(member);
  for (const item of list(window.localStorage, key)) {
    const answer = await post(item);
    answers.set(stamp(item), answer);
    if (answer.state === "later") continue;
    remove(window.localStorage, key, item.id, item.at);
    if (answer.state === "refused") refused = [...refused.filter((r) => r.item.id !== item.id), { item, message: answer.message }];
    tell();
  }
}

/** Calls line up, so nothing is ever sent twice at once. */
export function flush(member: string): Promise<void> {
  line = line.then(() => run(member)).catch(() => undefined);
  return line;
}

/** Keeps it on the phone first, then tries to send it. */
export async function deliver(member: string, item: Waiting): Promise<Answer> {
  let kept = false;
  try { kept = add(window.localStorage, queueKey(member), item); } catch { kept = false; }
  if (!kept) {
    const a = await post(item);
    return a.state === "later" ? { state: "later", message: "Not saved. This phone can't keep it. Stay on this screen and try again when you have signal." } : a;
  }
  tell();
  await flush(member);
  return answers.get(stamp(item)) ?? LATER;
}

export function throwAway(member: string, id: string) {
  remove(window.localStorage, queueKey(member), id);
  tell();
}
