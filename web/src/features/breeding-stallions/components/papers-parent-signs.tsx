import { SIGN_BLOCK_WORDS, type SignBlock } from "../domain/sign-block-words";

/** Shown where the signing form would be, when somebody else has to sign or has to be linked first. */
export function ParentSigns({ why }: { why: SignBlock }) {
  return <p role="note" className="rounded-[12px] border border-line bg-side px-3 py-3">{SIGN_BLOCK_WORDS[why]}</p>;
}
