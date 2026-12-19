import { Fragment } from "react";
import type { Metadata } from "next";
import { EmptyState } from "@core/ui";
import { supabaseServer } from "@core/supabase/server";

export const lentCardMetadata: Metadata = { title: "Horse card", robots: { index: false } };

type Card = { state: "open" | "ended" | "missing"; until?: string; name?: string; barn_name?: string; breed?: string; sex?: string; color?: string;
  foal_year?: number; markings?: string; place?: { page?: string; text?: string }; papers?: string; contact?: string; notes?: string };
const TOKEN = /^[0-9a-f]{36}$/;
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

// S22 /horse/card/[token]: what the owner lent, until the end date. Each open is logged for the owner.
export async function LentCardPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const sb = await supabaseServer();
  const { data } = TOKEN.test(token) ? await sb.rpc("lent_card_open", { p_token: token }) : { data: null };
  const c = (data ?? { state: "missing" }) as Card;
  if (c.state === "missing") return <main className="mx-auto max-w-[560px] p-4"><EmptyState icon="lock" title="This card isn't here" body="Check the link with the person who sent it." /></main>;
  if (c.state === "ended") return <main className="mx-auto max-w-[560px] p-4"><EmptyState icon="clock" title="This card has ended" body={`It was lent until ${day(c.until ?? "")} and has ended.`} /></main>;
  const facts: [string, string | number | undefined][] = [["Breed", c.breed], ["Sex", c.sex], ["Colour", c.color], ["Foaled", c.foal_year], ["Markings", c.markings],
    ["Lives at", [c.place?.page, c.place?.text].filter(Boolean).join(", ") || undefined], ["Registration", c.papers]];
  return (
    <main className="mx-auto grid max-w-[560px] gap-4 p-4">
      <section aria-labelledby="card-h" className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
        <h1 id="card-h" className="text-[26px] leading-tight">{c.barn_name || c.name}</h1>
        {c.barn_name && c.name && <p className="text-muted">{c.name}</p>}
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[17px]">
          {facts.filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => <Fragment key={k}><dt className="font-semibold">{k}</dt><dd>{v}</dd></Fragment>)}
        </dl>
        {c.notes && <p className="whitespace-pre-line rounded-[12px] bg-soft px-3 py-2">{c.notes}</p>}
        {c.contact && <a href={`tel:${c.contact.replace(/[^0-9+]/g, "")}`} className="btn btn-primary min-h-12 justify-self-start">Call the owner</a>}
        <p className="text-[14px] text-muted">Lent until {day(c.until ?? "")}. The owner sees each time this card is opened.</p>
      </section>
    </main>
  );
}
