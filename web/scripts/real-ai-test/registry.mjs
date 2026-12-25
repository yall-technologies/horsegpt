// Test only, never merged: answers the chat's three horse registry lookups from registry.json, the public pedigree records of the
// horses the 100 questions name, as the live registry gives them (four generations instead of six). No other lookup is answered.
import { createServer } from "node:http";
import { readFileSync } from "node:fs";

const PORT = Number(process.env.REGISTRY_PORT || 4010), MOST_FOUND = 25;
const data = JSON.parse(readFileSync(new URL("./registry.json", import.meta.url), "utf8"));
const rows = (text, keys) => (text ? text.split(";") : []).map((row) => { const cells = row.split("|"); return Object.fromEntries(keys.map((k, i) => [k, cells[i] || null])); });
const horses = rows(data.horses, ["horse_id", "name", "breed", "sex", "color", "foaled", "reg_no"]).map((h) => ({ ...h, source_url: null }));
const same = { 45285: "26417", 45604: "26417", 40227: "39616" }; // the registry holds these horses more than once
const ANSWERS = {
  horsegpt_horse_search: ({ p_q }) => {
    const q = String(p_q ?? "").trim().toUpperCase();
    return horses.filter((h) => h.name.includes(q)).sort((a, b) => Number(b.name === q) - Number(a.name === q) || a.name.localeCompare(b.name)).slice(0, MOST_FOUND);
  },
  horsegpt_horse_pedigree: ({ p_horse_id }) => rows(data.pedigrees[same[p_horse_id] ?? p_horse_id], ["path", "ancestor_name", "ancestor_foaled"])
    .map((a) => ({ gen: String(a.path.length), ancestor_breed: null, ancestor_color: null, ancestor_sex: null, ...a })),
  horsegpt_horse_offspring: ({ p_parent_name }) => rows(data.foals[String(p_parent_name ?? "").trim().toUpperCase()], ["horse_id", "name", "foaled"]).map((f) => ({ ...f, breed: null, parent: "S" })),
};
createServer(async (req, res) => {
  let body = "";
  for await (const piece of req) body += piece;
  const answer = ANSWERS[req.url.split("/").pop()];
  res.writeHead(answer ? 200 : 404, { "content-type": "application/json" }).end(JSON.stringify(answer ? answer(JSON.parse(body || "{}")) : {}));
}).listen(PORT, "127.0.0.1");
