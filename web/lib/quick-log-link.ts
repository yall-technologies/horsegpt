// The button chat shows for Quick log: opens the confirm card with the member's sentence. Pure, so it is unit-tested.
export function quickLogLink(sentence: string): { label: string; href: string } {
  const q = String(sentence).replace(/\s+/g, " ").trim().slice(0, 500);
  return { label: "Check and save this log", href: `/log?q=${encodeURIComponent(q)}` };
}
