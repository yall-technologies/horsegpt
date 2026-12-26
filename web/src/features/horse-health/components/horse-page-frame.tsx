import type { ReactNode } from "react";
import Link from "next/link";
import { PageHeader } from "@core/ui/page-header";

/** The top of every page about one horse's health: its title and the way back to the horse. */
export function HorsePageFrame({ animalId, name, title, sub, action, children }: { animalId: string; name: string; title: string; sub: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <>
      <p className="mb-1"><Link href={`/care/${animalId}`}>Back to {name}&apos;s health</Link></p>
      <PageHeader title={title} sub={sub} action={action} />
      {children}
    </>
  );
}
