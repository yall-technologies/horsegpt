import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { Icon, cx } from "@/components/ui";

const STEPS = ["Create account", "Your profile"];

// Frame for joining and the first profile step. Laptop: cream column with the logo and the steps.
// Phone: the logo on top, then the page.
export function SetupFrame({ step, children, footer }: { step: 1 | 2; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="min-h-dvh bg-main md:grid md:grid-cols-[360px_1fr]">
      <aside className="hidden border-r border-line bg-side px-8 py-8 md:block">
        <Logo />
        <ol aria-label="Steps" className="mt-12 grid gap-2.5">
          {STEPS.map((s, i) => {
            const n = i + 1;
            const done = n < step;
            const now = n === step;
            return (
              <li key={s} aria-current={now ? "step" : undefined}
                className={cx("flex min-h-14 items-center gap-3.5 rounded-[12px] px-3.5 font-semibold", now ? "border border-line bg-card text-ink" : "text-muted")}>
                <span aria-hidden="true" className={cx("grid h-8 w-8 shrink-0 place-items-center rounded-full text-[14px]",
                  done ? "bg-teal text-white" : now ? "border-2 border-teal text-teal" : "border-2 border-line text-muted")}>
                  {done ? <Icon name="check" size={18} /> : n}
                </span>
                <span>{s}<span className="sr-only">{done ? " (done)" : now ? " (now)" : ""}</span></span>
              </li>
            );
          })}
        </ol>
        <p className="mt-8 text-[14.5px] text-muted">You can change any of this later on your profile.</p>
      </aside>
      <main id="main" className="px-5 pb-12 pt-6 md:px-16 md:pt-12">
        <div className="md:hidden"><Logo /></div>
        <div className="mt-6 max-w-[692px] md:mt-0">{children}</div>
        {footer}
      </main>
    </div>
  );
}
