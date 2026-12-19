import Image from "next/image";

export function Bot({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <Image src="/logo-96.png" alt="" width={30} height={30} className="mt-0.5 hidden shrink-0 rounded-full md:block" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
