/** Cuts long text between lines, never inside one. */
export function wholeLines(text: string, max: number): string {
  if (text.length <= max) return text;
  return text.slice(0, Math.max(text.lastIndexOf("\n", max), 0));
}
