// The published results pages a person without an account may see once an admin turns that on, the slim page each one opens, and its share picture.
const SHOWN = /^\/results\/(picture\/)?(horse|rider|event)\/(equine|barrel|prca)\/([^/]+)$/;
export function openResultsPath(path: string): string | null {
  const [, picture = "", what, src, ref] = SHOWN.exec(path) ?? [];
  return ref ? `/open/results/${picture}${what}/${src}/${ref}` : null;
}
