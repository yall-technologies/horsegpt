import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui";

// Registry services: where to register a foal, transfer ownership, or check a name, straight on each breed
// registry's own site (only the registry can change its records), and what HorseGPT keeps for you meanwhile.
// Links checked 2026-12-16 on the registries' own help pages.
export const metadata: Metadata = { title: "Registry services" };

type Svc = { label: string; href: string };
const REGISTRIES: { name: string; note: string; services: Svc[] }[] = [
  {
    name: "AQHA (American Quarter Horse Association)",
    note: "Online business is done in your myAQHA account. Transfers need the seller's signed transfer or an online transfer from them.",
    services: [
      { label: "Register a foal online", href: "https://helpcenter.aqha.com/knowledge/how-do-i-register-my-foal-online" },
      { label: "Find a pending foal registration", href: "https://helpcenter.aqha.com/knowledge/how-do-i-find-pending-registration-of-my-foal" },
      { label: "Submit a transfer online", href: "https://helpcenter.aqha.com/knowledge/-can-i-submit-a-transfer-online" },
      { label: "What a transfer needs and costs", href: "https://helpcenter.aqha.com/knowledge/-what-is-required-to-complete-a-transfer-how-much-does-a-transfer-cost" },
      { label: "Tell AQHA you're the new owner", href: "https://helpcenter.aqha.com/knowledge/how-do-i-notify-aqha-im-the-new-owner-of-an-american-quarter-horse" },
      { label: "Get a horse or ownership record", href: "https://helpcenter.aqha.com/knowledge/how-do-i-get-my-horses-record-or-my-ownership-record" },
    ],
  },
  {
    name: "APHA (American Paint Horse Association)",
    note: "Online registrations and transfers go through PHcentral, APHA's member site, usually at a lower fee than paper.",
    services: [
      { label: "PHcentral (register, transfer, name)", href: "https://apha.com/phcentral/" },
      { label: "How to register your Paint", href: "https://apha.com/registration/" },
      { label: "Registration guides and forms", href: "https://apha.com/registration/registration-guides/" },
    ],
  },
];

export default function RegistryServices() {
  return (
    <div className="mx-auto grid max-w-[760px] gap-5">
      <PageHeader title="Registry services" sub="Register a foal, transfer a horse or check a name on the registry's own site. Only the registry can change its records." />
      <section className="grid gap-2 rounded-[14px] border border-line bg-card p-4">
        <h2 className="text-[18px]">What HorseGPT does meanwhile</h2>
        <ul className="grid list-disc gap-1 pl-5 text-[15.5px]">
          <li>Keep a photo or PDF of the papers on the horse: open the horse, then <strong>Edit horse</strong> or <Link href="/uploads">Uploads</Link>.</li>
          <li>Record a sale or lease between members: open the horse, then <strong>People</strong> and <strong>Sell or hand over</strong>. The horse page keeps the history.</li>
          <li>Breeding records and foal due dates: <Link href="/breeding">Breeding</Link>. Use them when you fill in the registry&apos;s foal application.</li>
        </ul>
      </section>
      {REGISTRIES.map((r) => (
        <section key={r.name} aria-label={r.name} className="grid gap-2">
          <h2 className="text-[18px]">{r.name}</h2>
          <p className="text-[15px] text-muted">{r.note}</p>
          <ul className="grid gap-1.5">
            {r.services.map((s) => (
              <li key={s.href}><a href={s.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-semibold">{s.label} <span className="sr-only">(opens the registry&apos;s site)</span> ↗</a></li>
            ))}
          </ul>
        </section>
      ))}
      <p className="text-[14px] text-muted">Links go to each registry&apos;s own help pages (checked Dec 16, 2026). Fees and steps are the registry&apos;s; check there before you send anything.</p>
    </div>
  );
}
