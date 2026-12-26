import { ActionForm } from "@/components/breeding/action-form";
import { chooseOffspring } from "../actions/offspring";

/** One button that shows or hides a foal or a post on this page. */
export function OffspringChoice({ parent, foal, post, choice, label }: { parent: string; foal?: string; post?: string; choice: "shown" | "hidden"; label: string }) {
  const hidden: Record<string, string> = { parent, choice, ...(foal ? { foal } : {}), ...(post ? { post } : {}) };
  return <ActionForm action={chooseOffspring} submit={label} icon={choice === "shown" ? "check" : "close"} hidden={hidden} variant="secondary" className="grid gap-1" />;
}
