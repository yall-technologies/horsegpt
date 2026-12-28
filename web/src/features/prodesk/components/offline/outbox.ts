// Sends what is waiting, one at a time. An item leaves the phone only when the server saved it. One it refused stays,
// with the reason, until it is saved again or cleared by the member.
import { markStop } from "../../actions/mark-stop";
import { saveVisit } from "../../actions/save-visit";
import { sortStops } from "../../actions/sort-stops";
import { OTHER_LOGIN, type Answer, type Waiting } from "../../domain/visit-item";
import { add, list, queueKey, refuse, remove } from "./queue";

export const CHANGED = "horsegpt:pro-waiting";
const LATER: Answer = { state: "later", message: "Saved on this phone. It sends when you have signal." };
const tell = () => window.dispatchEvent(new Event(CHANGED));

async function post(item: Waiting, member: string): Promise<Answer> {
  if (!navigator.onLine) return LATER;
  try {
    const a = item.kind === "visit" ? await saveVisit(item, member) : item.kind === "stop" ? await markStop(item, member) : await sortStops(item, member);
    return a.state === "later" && a.message !== OTHER_LOGIN ? LATER : a;
  } catch {
    return LATER;
  }
}

const answers = new Map<string, Answer>();
const stamp = (item: Pick<Waiting, "id" | "at">) => `${item.id}@${item.at}`;
const cleared = new Set<string>();
/** True when the member threw this very save away. Otherwise one that left the phone was sent, from here or from another tab. */
export const wasCleared = (item: Pick<Waiting, "id" | "at">): boolean => cleared.has(stamp(item));
let line: Promise<unknown> = Promise.resolve();

async function run(member: string): Promise<string> {
  const key = queueKey(member);
  for (const item of list(window.localStorage, key).filter((i) => !i.refused)) {
    const answer = await post(item, member);
    answers.set(stamp(item), answer);
    if (answer.message === OTHER_LOGIN) return OTHER_LOGIN;
    if (answer.state === "later") continue;
    if (answer.state === "ok") remove(window.localStorage, key, item.id, item.at);
    else refuse(window.localStorage, key, item.id, item.at, answer.message);
    tell();
  }
  return "";
}

/** Calls line up, so nothing is ever sent twice at once. Says why when it has to wait for its own member. */
export function flush(member: string): Promise<string> {
  const mine = line.then(() => run(member)).catch(() => "");
  line = mine;
  return mine;
}

/** Keeps it on the phone first, then tries to send it. */
export async function deliver(member: string, item: Waiting): Promise<Answer> {
  let kept = false;
  try { kept = add(window.localStorage, queueKey(member), item); } catch { kept = false; }
  if (!kept) {
    const a = await post(item, member);
    return a.state === "later" ? { state: "later", message: "Not saved. This phone can't keep it. Stay on this screen and try again when you have signal." } : a;
  }
  tell();
  const held = await flush(member);
  return answers.get(stamp(item)) ?? (held ? { state: "later", message: held } : LATER);
}

export function throwAway(member: string, id: string) {
  const key = queueKey(member);
  for (const item of list(window.localStorage, key)) if (item.id === id) cleared.add(stamp(item));
  remove(window.localStorage, key, id);
  tell();
}
