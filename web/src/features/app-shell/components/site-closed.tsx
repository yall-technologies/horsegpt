import Link from "next/link";
import { Icon } from "@core/ui";

/** What members see while "Closed for repairs" is on. Staff keep the whole site. */
export function SiteClosed({ note }: { note: string | null }) {
  return (
    <main id="main" className="grid min-h-dvh place-items-center bg-main p-6">
      <div className="grid max-w-[480px] justify-items-center gap-3 text-center">
        <Icon name="clock" size={36} className="text-muted" />
        <h1>Closed for a short repair</h1>
        <p>{note ?? "Your records are safe. Please come back in a little while."}</p>
        <Link href="/help" className="inline-flex min-h-11 items-center font-semibold">Read the help pages</Link>
      </div>
    </main>
  );
}
