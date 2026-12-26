import { listPrompts } from "../services/list-prompts";
import { Section } from "./bits";
import { PromptForm } from "./prompt-form";

/** The AI's instructions, the same for every model that answers. Closed until opened: some are long. */
export async function PromptsEditor() {
  const { rows, error } = await listPrompts();
  return (
    <Section id="ai-instructions" title="AI instructions" sub="What HorseGPT tells the AI, whichever model answers. Each save is a new version, and the old one is kept.">
      {error && <p role="alert" className="error-box">{error}</p>}
      <ul className="grid gap-4">
        {rows.map((r) => (
          <li key={r.key} className="rounded-[12px] border border-line p-4">
            <details>
              <summary className="min-h-11 cursor-pointer py-2 font-semibold">{r.about || r.key} <span className="text-[14px] font-normal text-muted">{r.key}</span></summary>
              <PromptForm row={r} key={r.version} />
            </details>
          </li>
        ))}
      </ul>
    </Section>
  );
}
