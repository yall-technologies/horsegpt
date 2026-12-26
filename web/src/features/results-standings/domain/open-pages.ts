// The published results pages a person without an account may see once an admin turns that on, and the slim page each one opens.
const SHOWN = /^\/results\/(horse|rider|event)\/(equine|barrel|prca)\/[^/]+$/;
export const openResultsPath = (path: string): string | null => (SHOWN.test(path) ? `/open${path}` : null);
