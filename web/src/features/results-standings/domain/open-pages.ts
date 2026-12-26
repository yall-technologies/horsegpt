// The published results pages a person without an account may see once an admin turns that on, and the slim page each one opens.
const SHOWN = /^\/results\/(horse|rider|event)\/(equine|barrel|prca)\/([^/]+)$/;
export function openResultsPath(path: string): string | null {
  const [, what, src, ref] = SHOWN.exec(path) ?? [];
  return ref ? `/open/results/${what}/${src}/${ref}` : null;
}
