// The published results pages a person without an account may see once an admin turns that on, and the slim page each one opens.
// A page's share picture opens at its own address.
const SHOWN = /^\/results\/(picture\/)?(horse|rider|event)\/(equine|barrel|prca)\/([^/]+)$/;
export function openResultsPath(path: string): string | null {
  const [, picture, what, src, ref] = SHOWN.exec(path) ?? [];
  if (!ref) return null;
  return picture ? path : `/open/results/${what}/${src}/${ref}`;
}
