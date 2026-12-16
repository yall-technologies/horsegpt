// Test-only stand-ins for the two outside services (the AI model and the horse registry), so the
// click-through tests are repeatable and cost nothing. Never used in production.
import http from "node:http";
import { readFileSync } from "node:fs";
import { normName } from "../lib/extract/core.ts";
import { exampleContext, exampleExtractions } from "../lib/extract/example.ts";

// The worked example (BRAZILLIONAIRE's paper, HEAVENS SAKES's Equistat PDF) for smart uploads:
// what the model "reads" from each file and what the registry returns for each name.
const EX = JSON.parse(readFileSync(new URL("../tests/fixtures/extracted-example.json", import.meta.url), "utf8"));
const [PAPER, REPORT] = exampleExtractions(EX).map((e) => e.read);
const CTX = exampleContext(EX);
const PED_FOR = new Map(Object.entries(CTX.foals).flatMap(([parent, list]) => list.map((f) => [f.horse_id, parent])));
const fileReadFor = (msgs) => {
  const text = JSON.stringify(msgs);
  if (/\.pdf|application\/pdf|Text of the PDF/i.test(text)) return REPORT;
  return PAPER;
};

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

// Event flyer import (Wave 3): what the model "reads" from any flyer the tests send.
const FLYER = {
  is_event_flyer: true, name: "Cedar Draw Spring Barrel Bash", kind: "jackpot", starts_on: "2027-04-17", ends_on: "2027-04-18",
  venue: "Cedar Draw Arena", city: "Weatherford", state: "TX", entries_close: "2027-04-10", payment_link: "https://example.org/pay",
  contact: "Show office (817) 555-0100", about: "Two-day open barrel jackpot with youth and senior classes. Stalls and RV hookups on site.",
  stall_price: 35, rv_price: 40,
  classes: [
    { name: "Open 4D", entry_fee: 50, added_money: 1000, starts: "Sat 10 AM" },
    { name: "Youth 3D", entry_fee: 25, added_money: null, starts: "Sat 9 AM" },
    { name: "Senior 3D", entry_fee: 30, added_money: 250, starts: "Sun 10 AM" },
  ],
};

// Results lookups (Wave 3): canned answers in the same shape as the real functions.
const RR = JSON.parse(readFileSync(new URL("../tests/fixtures/results-read.json", import.meta.url), "utf8"));
function resultsRead(fn, b) {
  const has = (v, re) => re.test(String(v ?? ""));
  switch (fn) {
    case "horsegpt_results_find": return has(b.p_q, /^.{0,1}$/) ? [] : RR.find.filter((h) => h.name.toLowerCase().startsWith(String(b.p_q).toLowerCase().trim()));
    case "horsegpt_results_for": return b.p_src === "prca" ? RR.rider_prca : b.p_src === "barrel" ? RR.horse_barrel : [];
    case "horsegpt_events_find": return RR.events.filter((e) => (!b.p_q || e.name.toLowerCase().includes(String(b.p_q).toLowerCase()))
      && (!b.p_discipline || (b.p_discipline === "reining" ? e.src === "equine" : b.p_discipline === "barrel_racing" ? e.src !== "equine" : false)));
    case "horsegpt_event_get": return RR.events.filter((e) => e.src === b.p_src && e.ref === b.p_ref).map((e) => ({ ...e, venue: null }));
    case "horsegpt_event_results": return b.p_src === "barrel" && b.p_ref === "962" ? RR.placings_barrel : [];
    case "horsegpt_standings_boards": return RR.boards;
    case "horsegpt_standings": return b.p_board === "barrel_horses" ? RR.standings : [];
    case "horsegpt_disciplines": return RR.disciplines;
    case "horsegpt_programs_find": return RR.programs;
    case "horsegpt_program_items": return b.p_slug === "bfa" ? RR.program_items : [];
    case "horsegpt_sales_find": return has(b.p_q, /mischief|hip 12/i) ? RR.sales : [];
    case "horsegpt_sire_progeny": return has(b.p_sire, /frenchmans guy/i) ? RR.progeny : [];
    case "horsegpt_incentive_payouts": return has(b.p_horse, /famous effort bug/i) || has(b.p_sire, /frenchmans guy/i) ? RR.payouts : [];
    default: return null;
  }
}

function json(res, code, body) { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); }

// The same two-step answer, streamed the way OpenAI-style servers stream (server-sent events).
// Tests can ask for any tool call by writing "MOCKTOOL name {json}" in the chat message; the reply then just points at the button.
function markedTool(body) {
  const last = [...(body.messages ?? [])].reverse().find((m) => m.role === "user");
  const text = typeof last?.content === "string" ? last.content : JSON.stringify(last?.content ?? "");
  // The message can arrive as plain text or JSON-encoded (quotes escaped), so accept both.
  const m = /MOCKTOOL (\w+) (\{.*?\})(?=\s|$|"|\\")/s.exec(text);
  if (!m) return null;
  for (const raw of [m[2], m[2].replace(/\\"/g, '"')]) {
    try { return { name: m[1], args: JSON.parse(raw) }; } catch { /* try the next form */ }
  }
  return null;
}

function streamReply(res, body) {
  res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" });
  const chunk = (delta, finish = null) =>
    res.write(`data: ${JSON.stringify({ id: "mock", object: "chat.completion.chunk", created: 0, model: body.model, choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`);
  const toolMsgs = (body.messages ?? []).filter((m) => m.role === "tool");
  const marked = markedTool(body);
  if (marked && toolMsgs.length) {
    const words = "Here is the button for that. Check the screen it opens, then tap the send button there.\n\n<<follow-ups>> What else can I do? | Show me the order of go".split(/(?<= )/);
    let n = 0;
    const t = setInterval(() => {
      if (n < words.length) { chunk({ content: words[n++] }); return; }
      clearInterval(t);
      chunk({}, "stop");
      res.end("data: [DONE]\n\n");
    }, 10);
    return;
  }
  if (toolMsgs.length === 0) {
    const call = marked ?? { name: "search_horses", args: { name: "Guns R For Thunder" } };
    chunk({ role: "assistant", tool_calls: [{ index: 0, id: "call_1", type: "function", function: { name: call.name, arguments: JSON.stringify(call.args) } }] });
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
      if (req.url.endsWith("horsegpt_horse_search")) {
        if (/thunder|guns/i.test(body.p_q)) return json(res, 200, [HORSE]);
        if (/acres|docsanna/i.test(body.p_q)) return json(res, 200, [ACRES]);
        return json(res, 200, (CTX.hits[normName(body.p_q)] ?? []).map((h) => ({ source_url: null, breed: "QUARTER HORSE", sex: null, color: null, ...h })));
      }
      if (req.url.endsWith("horsegpt_horse_pedigree")) {
        if (body.p_horse_id === "39616") return json(res, 200, PEDIGREE);
        if (body.p_horse_id === "5447175") return json(res, 200, ACRES_PED);
        const parent = PED_FOR.get(body.p_horse_id);
        const sire = parent && parent === normName("EL SHADY ZORRERO");
        return json(res, 200, sire ? [{ gen: "1", path: "S", ancestor_name: "EL SHADY ZORRERO", ancestor_breed: "QUARTER HORSE", ancestor_color: "GRAY", ancestor_foaled: CTX.ancestorYears[parent], ancestor_sex: null }] : []);
      }
      if (req.url.endsWith("horsegpt_horse_offspring")) {
        if (/acres of docsanna/i.test(body.p_parent_name)) return json(res, 200, ACRES_FOALS);
        if (/shawne bay/i.test(body.p_parent_name)) return json(res, 200, [{ horse_id: "39616", name: HORSE.name, breed: HORSE.breed, foaled: "2016", parent: "S" }]);
        return json(res, 200, (CTX.foals[normName(body.p_parent_name)] ?? []).map((f) => ({ ...f, breed: "QUARTER HORSE", parent: "S" })));
      }
      const rr = resultsRead(req.url.slice("/rest/v1/rpc/".length), body);
      if (rr) return json(res, 200, rr);
      return json(res, 404, {});
    }
    if (req.url === "/v1/chat/completions" && JSON.stringify(body.messages ?? []).includes("This is an event flyer")) {
      return setTimeout(() => json(res, 200, { id: "mock", object: "chat.completion", created: 0, model: body.model, usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(FLYER) } }] }), 300);
    }
    if (req.url === "/v1/chat/completions" && JSON.stringify(body.messages ?? []).includes("You read horse papers")) {
      const read = fileReadFor(body.messages);
      return setTimeout(() => json(res, 200, { id: "mock", object: "chat.completion", created: 0, model: body.model, usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(read) } }] }), 400);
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
