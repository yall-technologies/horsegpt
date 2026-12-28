// The server sends some pieces of a page inside comment marks (<!--$--> to <!--/$-->), and React takes each over a little later than
// the rest. Until then nothing may change the words in one. React puts its own mark on every element it has taken over.
const COMMENT = 8;
const OPENS = /^[$&]/, CLOSES = /^\/[$&]/;
const REACT_MARK = "__reactFiber$";

const isReacts = (el: object) => Object.keys(el).some((k) => k.startsWith(REACT_MARK));

/** Is this element the top of a piece React hasn't taken over yet? */
export function waitsForReact(el: Element): boolean {
  if (isReacts(el)) return false;
  if (el.id.startsWith("S:") && el.hasAttribute("hidden")) return true; // sent, but not yet put in its place
  let closed = 0;
  for (let n = el.previousSibling; n; n = n.previousSibling) {
    if (n.nodeType !== COMMENT) continue;
    const words = n.nodeValue ?? "";
    if (CLOSES.test(words)) closed++;
    else if (OPENS.test(words) && closed-- === 0) return true;
  }
  return false;
}

/**
 * The pieces still waiting for React, each with the time it was first seen. That time is kept after a piece is let go, so one React
 * never takes over is waited for once, not again and again.
 */
export function waitingList(giveUpMs: number, waits: (el: Element) => boolean = waitsForReact, now: () => number = Date.now) {
  const firstSeen = new WeakMap<Element, number>();
  const waiting = new Set<Element>();
  const later = (el: Element) => {
    if (!waits(el)) return false;
    const since = firstSeen.get(el) ?? now();
    firstSeen.set(el, since);
    if (now() - since > giveUpMs) return false;
    waiting.add(el);
    return true;
  };
  /** Takes the pieces that are done waiting off the list. The ones no longer on the page are dropped. */
  const ready = () => {
    const done: Element[] = [];
    for (const el of [...waiting]) {
      if (el.isConnected && later(el)) continue;
      waiting.delete(el);
      if (el.isConnected) done.push(el);
    }
    return done;
  };
  return { later, ready, any: () => waiting.size > 0 };
}
