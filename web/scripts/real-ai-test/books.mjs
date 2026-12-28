// Test copy only: loads the official rulebooks from their own sites, split the same way Admin > Knowledge sources does.
// Usage: DATABASE_URL=postgres://... node --no-warnings scripts/real-ai-test/books.mjs
import pg from "pg";
import { getDocumentProxy } from "unpdf";
import { splitBook } from "../../src/features/admin-support/domain/split-book.ts";

const BOOKS = [
  ["WPRA Rule Book 2027", "WPRA", "Women's Professional Rodeo Association", 2027, "https://wpra.com/pdfs/WPRA0128-Rulebook_2027.pdf"],
  ["NBHA Official Rulebook 2026", "NBHA", "National Barrel Horse Association", 2026, "https://nbha.com/wp-content/uploads/2025/12/NBHA-Rulebook-2026-Edition.pdf"],
  ["PRCA Rule Book 2026", "PRCA", "Professional Rodeo Cowboys Association", 2026, "https://prorodeo.org/Documents/Portal/Home/PrcaBusiness/2026-PRCA-Rule-Book.pdf"],
  ["BBR World Finals Rules and Conditions 2026", "BBR", "Better Barrel Races", 2026, "https://betterbarrelraces.com/sites/default/files/2026-02/2026%20BBRWF%20Rules%20%26%20Conditions.pdf"],
];
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
let failed = 0;
for (const [title, organization, publisher, year, url] of BOOKS) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(90_000) });
    if (!res.ok) throw new Error(`the site answered ${res.status}`);
    const pdf = await getDocumentProxy(new Uint8Array(await res.arrayBuffer()));
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const words = await (await pdf.getPage(i)).getTextContent();
      pages.push(words.items.map((it) => ("str" in it ? it.str + (it.hasEOL ? "\n" : " ") : "")).join(""));
    }
    const parts = splitBook(pages.join("\n"), 1200);
    const { rows } = await db.query("insert into horsegpt.knowledge_sources (title, organization, publisher, year, url, kind, added_by) values ($1, $2, $3, $4, $5, 'rulebook', null) returning id", [title, organization, publisher, year, url]);
    await db.query("insert into horsegpt.knowledge_chunks (source_id, seq, heading, body) select $1, (x ->> 'seq')::int, x ->> 'heading', x ->> 'body' from jsonb_array_elements($2::jsonb) x", [rows[0].id, JSON.stringify(parts)]);
    console.log(`${title}: ${pdf.numPages} pages, ${parts.length} passages`);
  } catch (e) { failed += 1; console.log(`${title}: NOT LOADED, ${e.message}`); }
}
await db.end();
process.exit(failed ? 1 : 0);
