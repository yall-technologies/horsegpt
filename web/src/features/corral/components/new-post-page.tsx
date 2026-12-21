import { Button, PageHeader } from "@core/ui";
import { createPost } from "../actions/create-post";

export function NewPostPage() {
  return (
    <div className="mx-auto grid max-w-[680px] gap-4">
      <PageHeader title="New Corral post" sub="Photo or video upload stays on this form." />
      <form action={createPost} className="grid gap-3">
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
