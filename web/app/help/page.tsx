import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { PublicPage } from "@/components/public-page";
import { ListenButton } from "@/components/learn/listen";

export const metadata: Metadata = { title: "Help" };
export const dynamic = "force-static";

const SECTIONS: { id: string; title: string; body: React.ReactNode }[] = [
  {
    id: "join", title: "How to join",
    body: (
      <>
        <p>HorseGPT is invite only. A member makes a personal invite link for your email address and sends it to you by text or email.</p>
        <p>Open the link, fill in your name, email and a password. Each link works once, only for the email it was made for, and expires after 30 days.</p>
        <p>No invite yet? Ask someone you know who is a member to send you one.</p>
      </>
    ),
  },
  {
    id: "sign-in", title: "Sign in",
    body: <p>Go to the <Link href="/sign-in">sign-in page</Link> and use the email and password you joined with. Forgot your password? Email us and we will help you set a new one.</p>,
  },
  {
    id: "ask", title: "Ask a question",
    body: (
      <>
        <p>Open <strong>Chat</strong>, type your question and tap <strong>Send</strong>. Ask about a horse by its registered name for the best answer.</p>
        <p>Facts from our records come with a small number like [1]. Tap it to see where the fact came from. If HorseGPT doesn&rsquo;t know, it says so. For health questions, your vet or farrier has the final word.</p>
        <p>Each member can ask up to 10 questions a minute and 200 a day.</p>
      </>
    ),
  },
  {
    id: "horse", title: "Look up a horse and its pedigree",
    body: <p>Open <strong>Horses</strong>, type the registered name (or the first few words of it) and tap <strong>Search horses</strong>. Tap a horse to see its pedigree. Blank spots mean that ancestor isn&rsquo;t in our records.</p>,
  },
  {
    id: "page", title: "Make a page",
    body: <p>Open <strong>Profiles</strong> and tap <strong>Make a page</strong>. Pick what it is: a farm or ranch, a business, a rider, a trainer, an event or an event producer. Add the name, where you are and a few lines about you. You can keep a page to yourself or show it to all members. Riders under 18 are shown by initials only.</p>,
  },
  {
    id: "add-horse", title: "Add a horse to a farm",
    body: <p>Open your farm or business page and tap <strong>Add horse</strong>. Type the horse&rsquo;s registered or show name, and any details you know: barn name, breed, sex, color, year foaled, sire and dam. You can only add horses to pages you made.</p>,
  },
  {
    id: "invite", title: "Invite someone",
    body: <p>Open <strong>Invite</strong>, type the email address of the person you want to invite and tap <strong>Make invite link</strong>. Send them the link by text or email. You can see when it was opened and when they joined.</p>,
  },
  {
    id: "report", title: "Report or block",
    body: (
      <>
        <p>See something wrong? Open the page, horse or member and tap <strong>Report</strong>. Pick a reason, add a note if you like, and tap twice to send. An admin reviews every report.</p>
        <p>To stop seeing someone&rsquo;s pages and horses, open their member page and tap <strong>Block</strong>. Your block list is on your profile page (<strong>You</strong>), where you can unblock them.</p>
        <p>If anyone is in danger, call 911 first.</p>
      </>
    ),
  },
  {
    id: "install", title: "Put HorseGPT on your phone",
    body: (
      <>
        <p><strong>iPhone (Safari):</strong> open HorseGPT, tap the Share button, then tap <strong>Add to Home Screen</strong>.</p>
        <p><strong>Android (Chrome):</strong> open HorseGPT, tap the menu (three dots), then tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</p>
        <p>It opens like an app. When your phone has no signal, it shows a plain &ldquo;No signal&rdquo; page until you&rsquo;re back online.</p>
      </>
    ),
  },
  {
    id: "delete", title: "Delete your data",
    body: (
      <>
        <p>You can delete your own pages, horses and chats in the app at any time.</p>
        <p>To delete your whole account and all your data, email <a href="mailto:support@horsegpt.com">support@horsegpt.com</a> from the email on your account. We answer within 30 days. See the <Link href="/privacy">privacy page</Link> for details.</p>
      </>
    ),
  },
];

export default function HelpPage() {
  return (
    <PublicPage className="mx-auto max-w-3xl px-4 py-8 grid gap-6">
      <Logo />
      <h1>Help</h1>
      <nav aria-label="Help topics" className="panel p-4">
        <ul className="grid gap-1 sm:grid-cols-2">
          {SECTIONS.map((s) => <li key={s.id}><a href={`#${s.id}`} className="inline-flex min-h-11 items-center">{s.title}</a></li>)}
        </ul>
      </nav>
      {SECTIONS.map((s) => (
        <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`} className="grid gap-2">
          <h2 id={`${s.id}-h`}>{s.title}</h2>
          <div id={`${s.id}-body`} className="grid gap-2">{s.body}</div>
          <ListenButton targetId={`${s.id}-body`} label={`Listen: ${s.title}`} />
        </section>
      ))}
      <section className="notice grid gap-1" aria-labelledby="contact-h">
        <h2 id="contact-h">Still stuck?</h2>
        <p>Email <a href="mailto:support@horsegpt.com">support@horsegpt.com</a>. Tell us what you tried and what happened.</p>
      </section>
    </PublicPage>
  );
}
