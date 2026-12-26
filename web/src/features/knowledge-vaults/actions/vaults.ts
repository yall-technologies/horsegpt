"use server";
import { revalidatePath } from "next/cache";
import { send } from "@features/learn/server";
import type { Told } from "@features/learn";
import { readBook, splitBook } from "@features/admin-support/server";
import { pdfWords } from "@features/uploads-documents/server";
import { isUuid } from "@/lib/learn-core";
import { vaultLimits, vaultOne } from "../data/vaults";
import { docName, memberReadError, withPages } from "../domain/vault-words";

const RELOAD: Told = { error: "Reload the page and try again." };
const NO_LIMITS: Told = { error: "Adding documents isn't working right now. Nothing was added. Try again soon." };
const NOT_YOURS: Told = { error: "You can't change that." };
const NO_WORDS: Told = { error: "No words could be read in that file. It may be pictures of pages." };
const BYTES_PER_MB = 1_048_576, MS = 1000, MANY_PAGES = 2000, MANY_LETTERS = 6_000_000, LINK_MAX = 497, PDF_START = "%PDF-";

type Limits = NonNullable<Awaited<ReturnType<typeof vaultLimits>>>;
type Words = { text: string; pageTexts?: string[] };

const field = (f: FormData, name: string) => String(f.get(name) ?? "").trim();
const idOf = (f: FormData, name: string) => { const v = field(f, name); return isUuid(v) ? v : null; };
function changed(ok: string, go?: string): Told {
  revalidatePath("/knowledge", "layout");
  return { ok, go };
}

// ---------- the vault: id to change one; title, visibility (private or public), team_id ----------
export async function saveVault(_: Told, f: FormData): Promise<Told> {
  const id = idOf(f, "id");
  const r = await send<string>("vault_save", {
    p_id: id, p_title: field(f, "title"), p_visibility: field(f, "visibility") === "public" ? "public" : "private", p_team: idOf(f, "team_id"),
  });
  if (!r.ok) return { error: r.error };
  return changed("Saved.", id ? undefined : `/knowledge/${r.data}`);
}

/** id, and away: 1 to put it away, 0 to bring it back. */
export async function putAwayVault(_: Told, f: FormData): Promise<Told> {
  const id = idOf(f, "id");
  if (!id) return RELOAD;
  const away = field(f, "away") === "1";
  const r = await send("vault_put_away", { p_id: id, p_away: away });
  return r.ok ? changed(away ? "Put away. Only you can see it now." : "Brought back.") : { error: r.error };
}

export async function removeDoc(_: Told, f: FormData): Promise<Told> {
  const id = idOf(f, "id");
  if (!id) return RELOAD;
  const r = await send("vault_doc_remove", { p_doc: id });
  return r.ok ? changed("Taken out.") : { error: r.error };
}

// ---------- add a document: vault_id, title, and one of body, file or url ----------
/** Checked before a file is opened or an address fetched, so only the owner can make the server do that work. */
async function mayAdd(f: FormData): Promise<{ vault: string; limits: Limits } | Told> {
  const vault = idOf(f, "vault_id");
  if (!vault) return RELOAD;
  if (!(await vaultOne(vault)).row?.mine) return NOT_YOURS;
  const limits = await vaultLimits();
  return limits ? { vault, limits } : NO_LIMITS;
}

async function keep(to: { vault: string; limits: Limits }, title: string, url: string | null, words: Words): Promise<Told> {
  const parts = withPages(splitBook(words.text, to.limits.knowledge_part_letters), words.pageTexts);
  const r = await send("vault_doc_add", {
    p_vault: to.vault, p_title: title, p_url: url, p_parts: parts.map(({ heading, body, page }) => ({ heading, body, page })),
  });
  if (!r.ok) return { error: r.error };
  return changed(`Added ${title}, in ${parts.length} ${parts.length === 1 ? "passage" : "passages"}.`);
}

export async function addPasted(_: Told, f: FormData): Promise<Told> {
  const to = await mayAdd(f);
  if (!("vault" in to)) return to;
  const text = field(f, "body");
  if (!text) return { error: "Paste or type the words first." };
  return keep(to, field(f, "title"), null, { text });
}

export async function addFile(_: Told, f: FormData): Promise<Told> {
  const to = await mayAdd(f);
  if (!("vault" in to)) return to;
  const file = f.get("file");
  if (!(file instanceof File) || !file.size) return { error: "Pick a PDF or a text file first." };
  const { knowledge_book_megabytes: megabytes, knowledge_book_wait_seconds: seconds } = to.limits;
  if (file.size > megabytes * BYTES_PER_MB) return { error: `That file is over ${megabytes} MB. Pick a smaller one.` };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const title = docName(field(f, "title"), file.name);
  if (new TextDecoder().decode(bytes.slice(0, PDF_START.length)) !== PDF_START) {
    const text = new TextDecoder().decode(bytes);
    if (!/\.txt$/i.test(file.name) || text.includes("\u0000")) return { error: "That isn't a PDF or a plain text file." };
    return keep(to, title, null, { text });
  }
  const read = await pdfWords(bytes, { maxPages: MANY_PAGES, maxChars: MANY_LETTERS, enough: Infinity, limitMs: seconds * MS });
  if ((read.pagesRead ?? 0) < read.pages) return { error: `Only ${read.pagesRead ?? 0} of ${read.pages} pages were read in time, so nothing was added. Try a shorter file.` };
  return read.text.trim() ? keep(to, title, null, read) : NO_WORDS;
}

export async function addAddress(_: Told, f: FormData): Promise<Told> {
  const to = await mayAdd(f);
  if (!("vault" in to)) return to;
  const typed = field(f, "url");
  let url: string;
  try { url = new URL(typed).href; } catch { return { error: "That isn't a web address." }; }
  if (url.length > LINK_MAX) return { error: "That address is too long. Download the file and pick it instead." };
  const read = await readBook(url, { megabytes: to.limits.knowledge_book_megabytes, seconds: to.limits.knowledge_book_wait_seconds });
  if ("error" in read) return { error: memberReadError(read.error) };
  return keep(to, docName(field(f, "title"), url), url, read);
}
