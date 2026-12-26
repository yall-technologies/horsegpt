import { APP_ICONS, CATEGORY_ORDER } from "../config/looks.ts";
import { blockSchema, FIELD_KINDS, headSchema, TOTAL_WAYS, type Block } from "./blocks.ts";
import { BLANK_HEAD, type HeadDraft } from "./made-draft-model.ts";
import { MADE_LINKS } from "./made-links.ts";

export const DESCRIBE_MIN = 10, DESCRIBE_MAX = 1000;
export type MadeDraft = { head: HeadDraft; blocks: Block[] };

/** What the prompt's placeholders are filled with: the parts, pictures and screens the code really has. */
export const draftPromptVars = (): Record<string, string> => ({
  parts: [
    "Answer with one JSON object and nothing else:",
    `{"name": up to 40 letters, "tagline": up to 60, "description": up to 600, "category": one of ${CATEGORY_ORDER.slice(0, -2).join(" | ")}, "icon": one of the icons, "tone": teal | gold | cream | ink, "blocks": [parts in order]}`,
    `{"type":"field","key":"lower_case_key","label":"...","kind":"${FIELD_KINDS.join(" | ")}","required":true or false,"hint":"...","unit":"only for number","options":["only for choice"]}`,
    `{"type":"checklist","key":"...","label":"...","items":["..."]}`,
    `{"type":"words","text":"..."}`,
    `{"type":"total","label":"...","how":"${TOTAL_WAYS.join(" | ")}","field":"key of a number or money field, left out for count"}`,
    `{"type":"link","label":"...","to":"one of the screens"}`,
    `{"type":"history"}`,
  ].join("\n"),
  icons: APP_ICONS.join(", "),
  screens: MADE_LINKS.map((l) => `${l.href} (${l.label})`).join(", "),
});

const SCREENS = new Set(MADE_LINKS.map((l) => l.href));

/** The model's answer as a draft the builder can open: parts that don't fit are left out. Null when nothing usable is left. */
export function draftFrom(answer: Record<string, unknown> | null): MadeDraft | null {
  if (!answer || !Array.isArray(answer.blocks)) return null;
  const head = { ...BLANK_HEAD };
  for (const at of ["name", "tagline", "description", "category", "icon", "tone"] as const) {
    const read = headSchema.shape[at].safeParse(answer[at]);
    if (read.success) Object.assign(head, { [at]: read.data });
  }
  const keys = new Set<string>();
  const fits = answer.blocks.flatMap((raw): Block[] => {
    const read = blockSchema.safeParse(raw);
    if (!read.success) return [];
    const b = read.data;
    if (b.type === "link" && !SCREENS.has(b.to)) return [];
    if (b.type === "field" && b.kind === "choice" && !b.options?.length) return [];
    if (b.type === "field" || b.type === "checklist") {
      if (keys.has(b.key)) return [];
      keys.add(b.key);
    }
    return [b];
  });
  const numbers = new Set(fits.flatMap((b) => (b.type === "field" && (b.kind === "number" || b.kind === "money") ? [b.key] : [])));
  const blocks = fits.filter((b, at) => (b.type !== "total" || b.how === "count" || (b.field !== undefined && numbers.has(b.field)))
    && (b.type !== "history" || fits.findIndex((x) => x.type === "history") === at));
  return blocks.some((b) => b.type !== "history") ? { head, blocks } : null;
}
