// Who answers. "first" is a pretend AI that always takes the code's first choice: it proves the code only.
const LINE = /^(\d+)\. (.*)$/gm;
const WAIT_MS = 120_000;

function first() {
  const kept = new Map();
  return async ({ prompt }) => {
    const head = prompt.split("\n\n")[0], lines = [...prompt.matchAll(LINE)];
    if (!lines.length) return "NONE";
    const again = lines.find((l) => l[2] === kept.get(head));
    if (!again) kept.set(head, lines[0][2]);
    return (again ?? lines[0])[1];
  };
}

/** Pretend AIs that always take the last real choice, or any choice at all. They keep to it when the list is shuffled,
 *  so they stand for an AI that is sure and mistaken. The line that opens with "None of these" or "Something else" is no real choice. */
const NOTHING = /^(?:None of these|Something else)/;
const steady = (choose) => {
  const kept = new Map();
  return async ({ prompt }) => {
    const [head] = prompt.split("\n\n"), lines = [...prompt.matchAll(LINE)], key = `${head}|${lines.map((l) => l[2]).sort().join("|")}`;
    if (!lines.length) return "NONE";
    const again = lines.find((l) => l[2] === kept.get(head) || l[2] === kept.get(key)), one = again ?? choose(lines);
    kept.set(key, one[2]);
    return one[1];
  };
};
const last = () => steady((lines) => lines.filter((l) => !NOTHING.test(l[2])).at(-1) ?? lines.at(-1));
/** The same seed gives the same run again. */
function random(seed) {
  let state = seed;
  const next = () => { state = (state * 1103515245 + 12345) % 2147483648; return state / 2147483648; };
  return steady((lines) => lines[Math.floor(next() * lines.length)]);
}

/** A model on this computer, through Ollama's own door. No other address is ever called. */
function local(model, url) {
  if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(url)) throw new Error("Only a model on this computer is allowed.");
  return async ({ system, prompt, most }) => {
    const reply = await fetch(`${url}/api/chat`, { method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(WAIT_MS),
      body: JSON.stringify({ model, stream: false, think: false, options: { temperature: 0, num_predict: most }, messages: [{ role: "system", content: system }, { role: "user", content: prompt }] }) });
    if (!reply.ok) throw new Error(`${reply.status} ${(await reply.text()).slice(0, 200)}`);
    return (await reply.json()).message?.content ?? "";
  };
}
const PRETEND = { first, last };
/** "first", "last", "random" (or "random:7" for another seed), or the name of a model on this computer. */
export function aiFor({ model, url }, turn = 1) {
  const seed = /^random(?::(\d+))?$/.exec(model);
  return seed ? random(Number(seed[1] ?? 1) * 7919 + turn) : PRETEND[model]?.() ?? local(model, url);
}
