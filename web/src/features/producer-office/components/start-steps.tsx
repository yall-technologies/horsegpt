import Link from "next/link";
import { linkClass } from "./section";

/** First visit: says the list is empty, then the three steps to a first event. */
export function StartSteps({ isProducer }: { isProducer: boolean }) {
  const steps = [
    { title: "Apply to run events", body: isProducer ? "Done. You are approved." : "Staff check that you run events. You can build a draft while you wait.", href: isProducer ? null : "#apply", link: "Go to the application" },
    { title: "Make your event", body: "Add the dates, then your classes and prices. Next time you can copy it.", href: "/producer/events/new", link: "Create an event" },
    { title: "Add your secretary", body: "Open your event and tap Staff and volunteers. Your secretary then sees it here.", href: null, link: "" },
  ];
  return (
    <>
      <h3>No events yet</h3>
      <ol className="grid gap-2">
        {steps.map((s, i) => (
          <li key={s.title} className="flex gap-3 rounded-[14px] border border-line bg-card p-4">
            <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-side font-bold num">{i + 1}</span>
            <div className="min-w-0">
              <h3>{s.title}</h3>
              <p className="text-[15.5px]">{s.body}</p>
              {s.href && <Link href={s.href} className={`${linkClass} inline-flex min-h-11 items-center`}>{s.link}</Link>}
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}
