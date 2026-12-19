// The AI's call recap reply: a summary and to-dos (who and when optional). Anything else is dropped.
export type RecapTodo = { text: string; who: string; when: string };
export type Recap = { summary: string; todos: RecapTodo[] };

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export function parseRecap(v: unknown): Recap | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const summary = str(o.summary);
  if (!summary) return null;
  const todos = Array.isArray(o.todos)
    ? o.todos.flatMap((t) => {
        if (!t || typeof t !== "object") return [];
        const x = t as Record<string, unknown>;
        return str(x.text) ? [{ text: str(x.text), who: str(x.who), when: str(x.when) }] : [];
      })
    : [];
  return { summary, todos };
}
