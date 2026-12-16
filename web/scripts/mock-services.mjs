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

// The chat asks for Spanish when the member picked Español: answer with a fixed Spanish reply.
const wantsSpanish = (body) => JSON.stringify(body.messages ?? []).includes("Answer in Spanish");
const spanish = (src) => `GUNS R FOR THUNDER es un **caballo Cuarto de Milla** nacido en 2016 [${src}]. Su padre es SHAWNE BAY y su madre es THUNDERS FIRST LADY [${src}].\n\n<<follow-ups>> ¿Quiénes son sus abuelos? | ¿Tiene potros registrados?`;

// Video and photo AI (lib/vision): one fixed, valid answer per kind, picked by the marker line in the prompt.
const VISION = {
  ride: { summary: "A steady, forward ride. Your horse stays relaxed and you keep a soft contact.", went_well: ["Even rhythm on the straight", "Eyes up through the turn"],
    work_on: [{ title: "Sit deeper in the turn", why: "Your weight tips forward as you turn.", try_this: "Ride circles at a walk, keeping your belt buckle up." },
      { title: "Quieter hands", why: "Your hands rise when you ask for speed.", try_this: "Hold a short crop under both thumbs for a few laps." },
      { title: "Straighter approach", why: "The horse drifts out before the turn.", try_this: "Set two cones as a gate on the line in." }],
    rider_position: ["Heels down and steady", "Shoulders a little ahead of the hips"], horse_notes: ["Ears forward and willing", "Good push from behind"],
    frames: [{ frame: 1, note: "Nice straight start, eyes up." }, { frame: 2, note: "Hands lift here: keep them low." }], retake_tips: [] },
  gait: { summary: "The trot looks even in most frames. In picture 2 the head is higher than in picture 1.", symmetry: "Steps look similar in length on both sides in these frames.",
    head_nod: "A small head lift may show in picture 2.", hip_hike: "Nothing clear in these frames.", frames: [{ frame: 1, note: "Trotting away, both hind legs reach evenly." }, { frame: 2, note: "Head a little higher here." }],
    call_vet_if: ["The horse won't put weight on a leg", "You find heat or swelling"], tell_your_vet: "I filmed a trot away and back on hard ground today. The head looked a little higher in one part of the clip.", retake_tips: [] },
  hoof: { summary: "The hoof looks fairly balanced side to side in these photos.", views: [{ view: "Bottom of the hoof", notes: ["Frog looks full and healthy", "Small chip at the toe"] }],
    balance: "Looks fairly even side to side.", angles: "Hoof and pastern look close to in line.", flares_and_cracks: ["A small flare on the outside wall"], ask_your_farrier: ["Is the outside flare something to address at the next trim?"], retake_tips: [] },
  saddle: { summary: "The saddle sits behind the shoulder and looks fairly level.", bridging: "No clear gap in the middle in this photo.", wither_clearance: "Looks like about two fingers of clearance.",
    level_seat: "The lowest point of the seat looks to be in the middle.", other: [], ask_your_fitter: ["Is the tree width right for this horse's withers?"], retake_tips: [] },
  conformation: { summary: "A well-balanced horse with a strong hip.", strengths: ["Strong hindquarters", "Good length of neck"], watch_points: ["Slightly long back"],
    by_area: [{ area: "Hip", note: "Deep and well-muscled." }, { area: "Legs", note: "Look straight from this angle." }], caveat: "Photos depend on angle and how the horse stands.", retake_tips: [] },
  body_condition: { score: 5, sure: "likely", by_area: [{ area: "Ribs", note: "Can't see ribs, likely can feel them." }, { area: "Tailhead", note: "Fat around the tailhead feels spongy-looking." },
    { area: "Neck", note: "Blends smoothly into the body." }, { area: "Withers", note: "Rounded over the top." }, { area: "Loin", note: "Back is level." }, { area: "Behind the shoulder", note: "Blends smoothly." }],
    reasoning: "The horse looks moderate: smooth lines, level back, ribs not visible.", next_steps: ["Feel the ribs and crest by hand to check", "Check again in 4 weeks"],
    caveat: "A photo can't feel fat cover.", retake_tips: [] },
  breed: { breeds: [{ name: "Quarter Horse", sure: "likely", why: "Muscular hindquarters and short back." }], color: { name: "Sorrel", sure: "likely", why: "Red coat with a matching mane and tail." },
    markings: "A star and one hind sock.", caveat: "Only papers or a DNA test can prove breed.", retake_tips: [] },
  markings: { color: "Sorrel", face: ["Star"], legs: [{ leg: "Left hind", marking: "Sock" }], other: [], matches: [{ horse_number: 1, sure: "likely", why: "Sorrel with a star, like the markings on file." }],
    caveat: "Markings can match more than one horse.", retake_tips: [] },
};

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
  const words = (wantsSpanish(body) ? spanish(src) : `GUNS R FOR THUNDER is a **Quarter Horse** foaled in 2016 [${src}]. Its sire is SHAWNE BAY and its dam is THUNDERS FIRST LADY [${src}].\n\n<<follow-ups>> Who are the grandparents? | Does it have foals on record?`).split(/(?<= )/);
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
      return json(res, 404, {});
    }
    const visionKind = req.url === "/v1/chat/completions" && /\[HorseGPT vision task: (\w+)\]/.exec(JSON.stringify(body.messages ?? []))?.[1];
    if (visionKind && VISION[visionKind]) {
      return setTimeout(() => json(res, 200, { id: "mock", object: "chat.completion", created: 0, model: body.model, usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(VISION[visionKind]) } }] }), 300);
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
        content: wantsSpanish(body) ? spanish(src) : `GUNS R FOR THUNDER is a Quarter Horse foaled in 2016 [${src}].` } }] });
    }
    json(res, 404, { error: "unknown mock route" });
  });
}).listen(Number(process.env.MOCK_SERVICES_PORT ?? 4010), () => console.log(`mock services on :${process.env.MOCK_SERVICES_PORT ?? 4010}`));
