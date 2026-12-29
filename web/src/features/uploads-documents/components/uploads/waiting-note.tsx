import { EmptyState } from "@core/ui/empty-state";

/** Files kept while no AI can read them: nothing for the member to do. */
export function WaitingNote({ action, className }: { action?: { label: string; href: string }; className?: string }) {
  return <EmptyState className={className} icon="doc" title="Saved, waiting to be read" action={action}
    body="HorseGPT's AI isn't available right now. Your files are saved and will be read by themselves when the AI is back, so you don't need to add them again." />;
}
