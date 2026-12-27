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
