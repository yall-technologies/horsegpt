import Image from "next/image";
import Link from "next/link";

export function Logo({ href = "/", size = 40 }: { href?: string; size?: number }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2 no-underline text-ink min-h-11" aria-label="HorseGPT home">
      <Image src="/logo-96.png" alt="" width={size} height={size} className="rounded-lg" priority />
      <span className="font-[family-name:var(--font-heading)] text-xl font-bold">HorseGPT</span>
    </Link>
  );
}
