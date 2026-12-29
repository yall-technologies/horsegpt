import { PublicPage } from "@features/app-shell";

// A wrong, old or switched-off link: all the same page, so it says nothing about any invoice.
export default function NotFound() {
  return (
    <PublicPage className="mx-auto grid max-w-md gap-4 px-4 py-10">
      <h1>That link doesn&apos;t work</h1>
      <p>Ask the barn that sent it for a new one.</p>
    </PublicPage>
  );
}
