import Link from "next/link";

export function ReportBlock({ targetHref }: { targetHref: string }) {
  return (
    <p className="flex flex-wrap gap-3 text-[15px]">
      <Link href={`/safety?report=${encodeURIComponent(targetHref)}`} className="tap-link">Report</Link>
      <Link href={`/safety?block=${encodeURIComponent(targetHref)}`} className="tap-link">Block</Link>
    </p>
  );
}
