import { SECTION_ICON, SECTION_LABEL } from "../config/setup-choices";
import { summary } from "../domain/setup-plan";
import { Icon, cx } from "@/components/ui";

export function ProfilePanel({ sections }: { sections: ReturnType<typeof summary> }) {
  return (
    <div className="grid">
      {sections.map((s) => (
        <section key={s.key} className="border-t border-line py-4">
          <h3 className="mb-2 flex items-center gap-2 text-[16px] font-bold"><Icon name={SECTION_ICON[s.key]} size={18} />{SECTION_LABEL[s.key]}</h3>
          <dl className="grid grid-cols-[130px_1fr] gap-x-3 gap-y-1.5 text-[15.5px]">
            {s.rows.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-muted">{k}</dt>
                <dd className={cx("long-text", v && v !== "Add later" ? "font-semibold" : "text-muted")}>{v ?? "Coming up"}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
