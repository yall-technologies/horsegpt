import { JoinQr } from "./join-qr";
import { ShareJoinLink } from "./share-join-link";

/** Your own /join/@username link, as a QR code to scan and a button that opens the phone's share sheet. */
export function JoinLinkCard({ path, url }: { path: string; url: string }) {
  return (
    <section aria-labelledby="join-link-h" className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
      <h2 id="join-link-h">Your own invite link</h2>
      <p className="text-muted">Anyone you give it to can join with it, as many people as you like. You&apos;re saved as the person who invited them.</p>
      <JoinQr text={url} label={`QR code for ${path}`} />
      <p className="long-text font-semibold">{path}</p>
      <ShareJoinLink path={path} />
    </section>
  );
}
