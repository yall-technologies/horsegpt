import { PageHeader } from "@core/ui";
import { loadManagedPages } from "../services/load-managed-pages";
import { NewPostForm } from "./new-post-form";

export async function NewPostPage() {
  const { managedPages, connectedEntities } = await loadManagedPages();
  return (
    <div className="mx-auto grid max-w-[680px] gap-4">
      <PageHeader
        title="New Corral post"
        sub="Post as yourself or a managed Farm, Business, Club, or Horse page."
      />
      <NewPostForm managedPages={managedPages} connectedEntities={connectedEntities} />
    </div>
  );
}
