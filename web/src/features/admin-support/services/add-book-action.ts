"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { liveNumbers } from "@core/policy/live";
import type { FormState } from "../components/reason-form";
import { parseBook } from "../domain/parse-book";
import { splitBook } from "../domain/split-book";
import { adminReason } from "./admin-reason";
import { readBook } from "./read-book";

/** Adds a rulebook from its public PDF address, so the chat can quote it. All of the book is saved, or nothing. */
export async function addBookAction(_: FormState, f: FormData): Promise<FormState> {
  const why = await adminReason(f);
  if ("error" in why) return why;
  const book = parseBook((k) => String(f.get(k) ?? ""));
  if ("error" in book) return book;
  const limits = await liveNumbers(["knowledge_book_megabytes", "knowledge_book_wait_seconds", "knowledge_book_pages", "knowledge_part_letters"] as const);
  const read = await readBook(book.url, { megabytes: limits.knowledge_book_megabytes, seconds: limits.knowledge_book_wait_seconds, pages: limits.knowledge_book_pages });
  if ("error" in read) return read;
  const parts = splitBook(read.text, limits.knowledge_part_letters);
  const sb = await supabaseServer();
  const { error } = await sb.rpc("admin_add_knowledge", {
    p_title: book.title, p_organization: book.organization, p_publisher: book.publisher, p_year: book.year, p_url: book.url,
    p_kind: "rulebook", p_parts: parts, p_reason: why.reason, p_replaces: book.replaces,
  });
  if (error?.message.includes("HG_ALREADY_HELD")) return { error: "We already hold the book at that address. To read it again, pick it under Takes the place of." };
  if (error) return { error: error.message.includes("older book is gone") ? "The older book is gone. Reload the page and try again." : "The book didn't save. Nothing was added. Try again." };
  revalidatePath("/admin/knowledge");
  return { done: `Added: ${read.pages} pages, ${parts.length} passages. The chat reads it from now on.` };
}
