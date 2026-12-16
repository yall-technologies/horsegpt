import Link from "next/link";
import { Logo } from "@/components/logo";

export default function Home() {
  return (
    <main id="main" className="mx-auto max-w-xl px-4 py-10 grid gap-8">
      <Logo />
      <section className="grid gap-4">
        <h1>HorseGPT is getting ready.</h1>
        <p>
          HorseGPT is a members-only app for riders, owners, breeders, trainers and barns: ask about any horse,
          look up pedigrees and results, and keep your barn records in one place.
        </p>
        <p>
          We are finishing the app and checking it before anyone can sign in. Members join with a personal invite.
          Riders of every age are welcome; riders under 13 join through a parent.
        </p>
        <p>
          Questions: <a href="mailto:support@horsegpt.com">support@horsegpt.com</a>
        </p>
      </section>
      <footer className="text-muted grid gap-1">
        <p>HorseGPT is operated by Yall Technologies LLC, a Wyoming limited liability company.</p>
        <p><Link href="/privacy">Privacy policy</Link></p>
      </footer>
    </main>
  );
}
