// What a person reads when the database refuses or fails. Never the raw message: it names tables, columns and rules.
export type DbError = { code?: string; message?: string } | null | undefined;

const NOT_BUILT = /does not exist|could not find the (function|table)|schema cache/i;
const CODED = /HG_[A-Z_]+:\s*(\S.*)$/s;
// Our own database functions raise short sentences for people ("Sign in first", "Horse not found") under this code.
const OURS = "P0001";
const SENTENCE = /^[A-Za-z][A-Za-z0-9 ,.'’$()+:;?&-]*$/;

/** The words our own checks wrote for people, or null when the message is the database's own. */
export function ownWords(e: DbError): string | null {
  const message = e?.message ?? "";
  const coded = CODED.exec(message)?.[1];
  const words = coded ?? (e?.code === OURS && SENTENCE.test(message) ? message : null);
  if (!words || NOT_BUILT.test(words)) return null;
  const said = words.trim();
  return `${said.charAt(0).toUpperCase()}${said.slice(1)}${/[.!?]$/.test(said) ? "" : "."}`;
}

export const isNotBuilt = (e: DbError) => NOT_BUILT.test(e?.message ?? "");

/** Only our own refusal code, for an address or a lookup. The rest of a database message never goes in a link. */
export const refusalCode = (e: DbError) => /HG_[A-Z_]+/.exec(e?.message ?? "")?.[0] ?? "not-saved";

/** Thrown with words meant for the person on the screen. */
export class SaidProblem extends Error {}
