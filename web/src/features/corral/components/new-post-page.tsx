import { Button, PageHeader } from "@core/ui";
import { createPost } from "../actions/create-post";
import { loadManagedPages } from "../services/load-managed-pages";
import { PostAsSwitcher } from "./post-as-switcher";

export async function NewPostPage() {
  const { managedPages, connectedEntities } = await loadManagedPages();
  return (
    <div className="mx-auto grid max-w-[680px] gap-4">
      <PageHeader
        title="New Corral post"
        sub="Post as yourself or a managed Farm, Business, Club, or Horse page."
      />
      <form action={createPost} className="grid gap-3">
        <PostAsSwitcher
          managedPages={managedPages}
          connectedEntities={connectedEntities}
        />
        <label htmlFor="body">Post</label>
        <textarea id="body" name="body" required className="input min-h-12" />
        <label htmlFor="media_kind">Media</label>
        <select id="media_kind" name="media_kind" className="input min-h-12">
          <option value="none">Text only</option>
          <option value="photo">Photo</option>
          <option value="video">Video</option>
        </select>
        <Button type="submit" variant="primary">Share</Button>
      </form>
    </div>
  );
}
