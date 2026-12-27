"use server";
import { change } from "../data/call";
import { id, say, text, TEXT } from "../domain/form";

export type Answered = { ok: boolean; message: string; thread: string | null } | null;

/** Send one of my ads to the member who wants it. It goes as a message. */
export async function wantAnswerAction(_: Answered, f: FormData): Promise<Answered> {
  const want = id(f, "want");
  const listing = id(f, "listing");
  if (!want || !listing) return { ...say(false, "Pick one of your ads.")!, thread: null };
  const r = await change<string>("want_answer", { p_want: want, p_listing: listing, p_body: text(f, "body", TEXT.body) });
  return r.ok ? { ok: true, message: "Sent. It's in your Messages.", thread: r.id } : { ok: false, message: r.error, thread: null };
}
