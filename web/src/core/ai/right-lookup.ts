import type { ToolCallRepairFunction, ToolSet } from "ai";

type Shape = { properties?: Record<string, unknown>; required?: string[] };
const parts = (name: string) => new Set(name.toLowerCase().split(/[^a-z]+/).filter(Boolean));

/** An AI sometimes asks for a lookup by a name that is close but wrong ("house_pedigree"). When what it sent fits one
 *  lookup better than every other, that one runs. Only lookups that read are ever picked, never one that changes anything. */
export const rightLookup = (onlyRead: readonly string[]): ToolCallRepairFunction<ToolSet> => async ({ toolCall, tools, inputSchema }) => {
  if (tools && toolCall.toolName in tools) return null; // the name was right and what it sent was not: the AI hears why
  let sent: string[];
  try { sent = Object.keys(JSON.parse(toolCall.input) as object); } catch { return null; }
  const said = parts(toolCall.toolName);
  const fits = await Promise.all(onlyRead.filter((name) => name in (tools ?? {})).map(async (name) => {
    const { properties = {}, required = [] } = await inputSchema({ toolName: name }) as Shape;
    const takesIt = sent.length > 0 && sent.every((key) => key in properties) && required.every((key) => sent.includes(key));
    return { name, score: takesIt ? 1 + [...parts(name)].filter((part) => said.has(part)).length : 0 };
  }));
  fits.sort((a, b) => b.score - a.score);
  const [best, next] = fits;
  return best?.score && best.score > (next?.score ?? 0) ? { ...toolCall, toolName: best.name } : null;
};
