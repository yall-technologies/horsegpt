// Older import path. New code imports from "@/components/ui".
import { EmptyState as UiEmptyState } from "@/components/ui/empty-state";
export { LoadingRows } from "@/components/ui/skeleton";

export function EmptyState({ title, body, action }: { title: string; body: string; action?: { label: string; href: string } }) {
  return <UiEmptyState title={title} body={body} action={action} />;
}

export function ErrorBox({ title, body }: { title: string; body: string }) {
  return (
    <div role="alert" className="error-box">
      <p className="font-semibold">{title}</p>
      <p>{body}</p>
    </div>
  );
}
