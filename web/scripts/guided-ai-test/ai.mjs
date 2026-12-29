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
export const aiFor = ({ model, url }) => (model === "first" ? first() : local(model, url));
