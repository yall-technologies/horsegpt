import { Icon } from "@core/ui";

/** Shown to the person who got the message, never to the one who sent it. Shows nothing when there is nothing to say. */
export function ScamWarning({ title = "Be careful with this message", why }: { title?: string; why: string[] | undefined }) {
  if (!why?.length) return null;
  return (
    <div role="note" className="notice mt-2 grid gap-1 text-[15px]" data-testid="scam-warning">
      <p className="flex items-center gap-2 font-semibold"><Icon name="alert" size={18} />{title}</p>
      <ul className="grid list-disc gap-1 pl-6">{why.map((w) => <li key={w}>{w}</li>)}</ul>
      <p>This is an automatic check, and it can be wrong. Never send money, a code or your bank details to someone you haven&rsquo;t met.</p>
    </div>
  );
}
