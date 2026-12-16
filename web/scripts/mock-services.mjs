// Test-only stand-ins for the two outside services (the AI model and the horse registry), so the
// click-through tests are repeatable and cost nothing. Never used in production.
import http from "node:http";

const HORSE = { horse_id: "39616", name: "GUNS R FOR THUNDER", breed: "QUARTER HORSE", sex: null, color: "SORREL", foaled: "2016", reg_no: null, source_url: null };
const PEDIGREE = [
  ["1", "S", "SHAWNE BAY", "QUARTER HORSE"], ["1", "D", "THUNDERS FIRST LADY", "QUARTER HORSE"],
  ["2", "SS", "FAMOUS BAY", "QUARTER HORSE"], ["2", "SD", "SHAWNE DASH", "QUARTER HORSE"],
  ["2", "DS", "FIRST DOWN DASH", "QUARTER HORSE"], ["2", "DD", "LADY THUNDER", "QUARTER HORSE"],
].map(([gen, path, ancestor_name, ancestor_breed]) => ({ gen, path, ancestor_name, ancestor_breed, ancestor_color: null, ancestor_foaled: null, ancestor_sex: null }));

// Second sample horse with three generations (the pedigree from the approved horse-page mockup).
const ACRES = { horse_id: "5447175", name: "ACRES OF DOCSANNA", breed: "QUARTER HORSE", sex: "MARE", color: "SORREL", foaled: "2010", reg_no: "5447175", source_url: null };
const ACRES_PED = [
  ["S", "ACRES OF RED", "SORREL", "1991"], ["D", "DOCASANNA", "SORREL", "1993"],
  ["SS", "BOB ACRE DOC", "CHESTNUT", "1981"], ["SD", "DOCS RED UN", "SORREL", "1978"], ["DS", "ESPECIAL", "SORREL", "1976"], ["DD", "DOCASAN", "SORREL", "1978"],
  ["SSS", "SON OFA DOC", "SORREL", "1975"], ["SSD", "SAPP'S SANDY", "SORREL", "1964"], ["SDS", "DOC'S LYNX", "SORREL", "1969"], ["SDD", "MISS LADY BLONDY", "PALOMINO", "1968"],
  ["DSS", "DOC BAR", "CHESTNUT", "1956"], ["DSD", "WAR LEOS LADY", "SORREL", "1967"], ["DDS", "PEPPY SAN", "SORREL", "1959"], ["DDD", "DOCS LOBLOLLY", "BAY", "1973"],
].map(([path, ancestor_name, ancestor_color, ancestor_foaled]) => ({ gen: String(path.length), path, ancestor_name, ancestor_breed: "QUARTER HORSE", ancestor_color, ancestor_foaled, ancestor_sex: null }));
const ACRES_FOALS = [
  { horse_id: "900001", name: "SAMPLE FOAL BY ACRES", breed: "QUARTER HORSE", foaled: "2016", parent: "D" },
  { horse_id: "900002", name: "SAMPLE SECOND FOAL", breed: "QUARTER HORSE", foaled: "2018", parent: "D" },
];

function json(res, code, body) { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); }

// The same two-step answer, streamed the way OpenAI-style servers stream (server-sent events).
function streamReply(res, body) {
  res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" });
  const chunk = (delta, finish = null) =>
    res.write(`data: ${JSON.stringify({ id: "mock", object: "chat.completion.chunk", created: 0, model: body.model, choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`);
  const toolMsgs = (body.messages ?? []).filter((m) => m.role === "tool");
  if (toolMsgs.length === 0) {
    chunk({ role: "assistant", tool_calls: [{ index: 0, id: "call_1", type: "function", function: { name: "search_horses", arguments: JSON.stringify({ name: "Guns R For Thunder" }) } }] });
    chunk({}, "tool_calls");
    res.end("data: [DONE]\n\n");
    return;
  }
  let src = 1;
  try { src = JSON.parse(toolMsgs[0].content)[0]?.source ?? 1; } catch { /* keep 1 */ }
  const words = `GUNS R FOR THUNDER is a **Quarter Horse** foaled in 2016 [${src}]. Its sire is SHAWNE BAY and its dam is THUNDERS FIRST LADY [${src}].\n\n<<follow-ups>> Who are the grandparents? | Does it have foals on record?`.split(/(?<= )/);
  let i = 0;
  const timer = setInterval(() => {
    if (i < words.length) { chunk({ content: words[i++] }); return; }
    clearInterval(timer);
    chunk({}, "stop");
    res.end("data: [DONE]\n\n");
  }, 15);
}

http.createServer((req, res) => {
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => {
    let body;
    try { body = raw ? JSON.parse(raw) : {}; } catch { return json(res, 400, { message: "bad json" }); }
    if (req.url.startsWith("/rest/v1/rpc/")) {
      if (body.p_key !== "test-lookup-key") return json(res, 403, { message: "not allowed" });
      if (req.url.endsWith("horsegpt_horse_search")) return json(res, 200, /thunder|guns/i.test(body.p_q) ? [HORSE] : /acres|docsanna/i.test(body.p_q) ? [ACRES] : []);
      if (req.url.endsWith("horsegpt_horse_pedigree")) return json(res, 200, body.p_horse_id === "39616" ? PEDIGREE : body.p_horse_id === "5447175" ? ACRES_PED : []);
      if (req.url.endsWith("horsegpt_horse_offspring") && /acres of docsanna/i.test(body.p_parent_name)) return json(res, 200, ACRES_FOALS);
      if (req.url.endsWith("horsegpt_horse_offspring")) return json(res, 200, /shawne bay/i.test(body.p_parent_name) ? [{ horse_id: "39616", name: HORSE.name, breed: HORSE.breed, foaled: "2016", parent: "S" }] : []);
      return json(res, 404, {});
    }
    if (req.url === "/v1/chat/completions" && body.stream) return streamReply(res, body);
    if (req.url === "/v1/chat/completions") {
      const msgs = body.messages ?? [];
      const toolMsgs = msgs.filter((m) => m.role === "tool");
      const base = { id: "mock", object: "chat.completion", created: 0, model: body.model, usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } };
      if (toolMsgs.length === 0) {
        return json(res, 200, { ...base, choices: [{ index: 0, finish_reason: "tool_calls", message: { role: "assistant", content: null,
          tool_calls: [{ id: "call_1", type: "function", function: { name: "search_horses", arguments: JSON.stringify({ name: "Guns R For Thunder" }) } }] } }] });
      }
      let src = 1;
      try { src = JSON.parse(toolMsgs[0].content)[0]?.source ?? 1; } catch { /* keep 1 */ }
      return json(res, 200, { ...base, choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant",
        content: `GUNS R FOR THUNDER is a Quarter Horse foaled in 2016 [${src}].` } }] });
    }
    json(res, 404, { error: "unknown mock route" });
  });
}).listen(Number(process.env.MOCK_SERVICES_PORT ?? 4010), () => console.log(`mock services on :${process.env.MOCK_SERVICES_PORT ?? 4010}`));
