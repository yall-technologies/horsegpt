import Link from "next/link";

export function ReportBlock({ targetHref }: { targetHref: string }) {
  return (
    <p className="flex justify-center gap-5 text-[13px]">
      <Link href={`/safety?report=${encodeURIComponent(targetHref)}`} className="tap-link text-muted no-underline">Report</Link>
      <Link href={`/safety?block=${encodeURIComponent(targetHref)}`} className="tap-link text-muted no-underline">Block</Link>
    </p>
  );
}
