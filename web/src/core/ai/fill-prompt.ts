export class PromptMissing extends Error {}

// Fills {{name}} from vars. A placeholder with no value is left out loudly, so a renamed one is noticed.
export function fillPrompt(text: string, vars: Record<string, string> = {}) {
  return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const v = vars[name];
    if (v === undefined) throw new PromptMissing(`prompt value {{${name}}} was not given`);
    return v;
  });
}
