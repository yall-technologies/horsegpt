import { Button, PageHeader } from "@core/ui";
import { createPost } from "../actions/create-post";
import { loadManagedPages } from "../services/load-managed-pages";
import { PostAsSwitcher } from "./post-as-switcher";

export async function NewPostPage() {
  const { managedPages, connectedEntities } = await loadManagedPages();
  return (
    <div className="mx-auto grid max-w-[680px] gap-4">
      <PageHeader
        title="New post"
      />
      <form action={createPost} className="grid gap-3">
        <label htmlFor="body" className="sr-only">Post</label>
        <textarea id="body" name="body" required className="input min-h-40" placeholder="What happened at the barn?" />
        <PostAsSwitcher managedPages={managedPages} connectedEntities={connectedEntities} />
        <Button type="submit" variant="primary">Post</Button>
      </form>
    </div>
  );
}
