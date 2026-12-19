import Link from "next/link";
import { SECTION_LABEL } from "../config/setup-choices";
import { summary } from "../domain/setup-plan";
import type { SectionKey } from "../domain/setup-types";
import { Button, Icon, buttonClass, cx } from "@/components/ui";

export function Review({ sections, onEdit }: { sections: ReturnType<typeof summary>; onEdit: (k: SectionKey) => void }) {
  return (
    <div className="mx-auto max-w-[904px]">
      <h1 className="text-[30px] md:text-[32px]">Here&rsquo;s your profile</h1>
      <p className="mt-1.5 text-[17px] text-muted">Check it over. Tap Edit to change any part. Nothing is saved until you say so.</p>
      <div className="mt-6 grid gap-4 md:grid-cols-2 md:items-start">
        {sections.map((s) => (
          <section key={s.key} aria-labelledby={`sec-${s.key}`} className="rounded-[16px] border border-line bg-card p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 id={`sec-${s.key}`}>{SECTION_LABEL[s.key]}</h2>
              {s.key === "you" ? (
                <Link href="/setup" className={buttonClass("secondary", "sm", "no-underline")} aria-label="Edit About you"><Icon name="pencil" size={18} />Edit</Link>
              ) : (
                <Button variant="secondary" size="sm" icon="pencil" onClick={() => onEdit(s.key)} aria-label={`Edit ${SECTION_LABEL[s.key]}`}>Edit</Button>
              )}
            </div>
            <dl className="grid grid-cols-[minmax(110px,40%)_1fr] gap-x-4 gap-y-2.5">
              {s.rows.filter(([, v]) => v !== null).map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-muted">{k}</dt>
                  <dd className={cx("long-text", v !== "Add later" ? "font-semibold" : "text-muted")}>{v}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </div>
  );
}
