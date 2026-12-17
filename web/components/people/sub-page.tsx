import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/ui";

// Frame for the People sub-screens: a back link, the title and one line saying what happens here.
export function SubPage({ back, backLabel, title, sub, children, wide }: {
  back: string; backLabel: string; title: string; sub?: ReactNode; children: ReactNode; wide?: boolean;
}) {
  return (
    <div className={`mx-auto grid w-full gap-5 ${wide ? "max-w-[952px]" : "max-w-[720px]"}`}>
      <div className="grid gap-1">
        <Link href={back} className="inline-flex min-h-12 items-center gap-1.5 justify-self-start">
          <Icon name="chevronLeft" size={18} />{backLabel}
        </Link>
        <h1 className="long-text">{title}</h1>
        {sub && <div className="text-[15px] text-muted md:text-base">{sub}</div>}
      </div>
      {children}
    </div>
  );
}

// Grey section label used above each card ("Owners", "Working with Doc").
export function SectionLabel({ id, children }: { id?: string; children: ReactNode }) {
  return <h2 id={id} className="text-[15px] font-semibold text-muted">{children}</h2>;
}
