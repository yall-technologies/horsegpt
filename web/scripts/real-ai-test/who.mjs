// Asks each platform AI account one small question and which account its key belongs to. Never prints a key; the
// address is shown with most letters hidden. Exits 0 when at least one account answers.
const HOST = "https://ollama.com";
const KEYS = { main: process.env.OLLAMA_API_KEY, backup: process.env.OLLAMA_API_KEY_BACKUP };
const hide = (s) => String(s ?? "").replace(/^(.{0,5})[^@]*(@.*)?$/, "$1***$2");
const clean = (s, key) => String(s).split(key).join("[key]").replace(/[^\s@"]+@[^\s@"]+/g, (m) => hide(m)).slice(0, 500);
const ask = async (key, path, body) => {
  try {
    const r = await fetch(HOST + path, { method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify(body ?? {}), signal: AbortSignal.timeout(40000) });
    return { status: r.status, text: await r.text() };
  } catch (e) { return { status: 0, text: `${e.name} ${e.message}` }; }
};
console.log("both names hold the same key:", Boolean(KEYS.main) && KEYS.main === KEYS.backup);
let up = false;
for (const [name, key] of Object.entries(KEYS)) {
  if (!key) { console.log(`ACCOUNT ${name}: no key set`); continue; }
  if (key !== key.trim()) console.log(`ACCOUNT ${name}: the saved key has spaces around it`);
  const me = await ask(key, "/api/me");
  let who = null; try { who = JSON.parse(me.text); } catch { /* not json */ }
  const get = (k) => who?.[k] ?? who?.[k[0].toUpperCase() + k.slice(1)];
  console.log(`ACCOUNT ${name}: who ${me.status}`, who && get("email") ? `email ${hide(get("email"))}, name ${hide(get("name"))}, plan ${get("plan")}, fields ${Object.keys(who).join(",")}` : clean(me.text, key));
  for (const model of ["deepseek-v4.1-flash", "glm-5.4"]) {
    const a = await ask(key, "/api/chat", { model, stream: false, messages: [{ role: "user", content: "Reply with the word ok." }] });
    if (a.status === 200) up = true;
    console.log(`ACCOUNT ${name}: ${model} ${a.status}`, a.status === 200 ? "ANSWERED" : clean(a.text, key));
  }
  const s = await ask(key, "/api/web_search", { query: "barrel racing", max_results: 1 });
  console.log(`ACCOUNT ${name}: web search ${s.status}`, s.status === 200 ? "ANSWERED" : clean(s.text, key));
}
process.exit(up ? 0 : 1);
