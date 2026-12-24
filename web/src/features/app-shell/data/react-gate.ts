// A page arrives as finished HTML and React takes it over piece by piece. If the words of a piece change before
// that, React finds text it didn't expect, throws the piece away and draws it again. React marks every node it has
// taken over, so this gate lets those through at once and holds the rest until their mark appears.

const REACT_MARK = "__reactFiber$";
const LOOK_AGAIN_MS = 60;
const GIVE_UP_MS = 4000; // raw HTML inside a page never gets a mark, so it goes through after this long

export type Gate = { ready: (node: Node) => boolean; stop: () => void };

const marked = (node: Node | null) => node !== null && Object.keys(node).some((key) => key.startsWith(REACT_MARK));
const taken = (node: Node) => marked(node) || (node.nodeType === Node.TEXT_NODE && marked(node.parentNode));

/** `ready` says whether a node may change now. If not, `run` is called with it as soon as it may. */
export function reactGate(run: (node: Node) => void): Gate {
  const waiting = new Map<Node, number>();
  let timer: ReturnType<typeof setTimeout> | undefined;

  function look() {
    timer = undefined;
    const now = Date.now();
    for (const [node, until] of [...waiting]) {
      if (node.isConnected && !taken(node) && now < until) continue;
      waiting.delete(node);
      if (node.isConnected) run(node);
    }
    if (waiting.size > 0) timer = setTimeout(look, LOOK_AGAIN_MS);
  }

  return {
    ready(node) {
      if (taken(node)) return true;
      if (!waiting.has(node)) waiting.set(node, Date.now() + GIVE_UP_MS);
      timer ??= setTimeout(look, LOOK_AGAIN_MS);
      return false;
    },
    stop() {
      clearTimeout(timer);
      waiting.clear();
    },
  };
}
