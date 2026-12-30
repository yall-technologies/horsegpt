import type { Said } from "@/lib/coggins-saved";

/** What a save said back. Sent as lines, each sentence is its own piece of text, so each finds its Spanish. */
export const SaidLines = ({ said }: { said: Said }) => (said.lines ? <span>{said.lines.map((line, i) => <span key={i}>{line} </span>)}</span> : said.message);
