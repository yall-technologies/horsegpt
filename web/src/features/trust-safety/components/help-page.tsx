import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@core/ui/logo";
import { PublicPage } from "@features/app-shell";
import { HelpCenter, type Article } from "@features/admin-support";


// Public help center: readable without signing in. Company contact only (never a person's name).
const GROUPS = ["Getting started", "Horses and records", "Plans and your data", "Safety", "On your phone"];

const ARTICLES: Article[] = [
  { id: "join", group: "Getting started", title: "How to join", words: "invite link sign up account email password new",
    body: <>
      <p>HorseGPT is invite only. A member makes a personal invite link for your email address and sends it to you by text or email.</p>
      <p>Open the link and fill in your name, email and a password. Each link works once, only for the email it was made for, and expires after 30 days.</p>
      <p>No invite yet? Ask someone you know who is a member to send you one.</p></> },
  { id: "invite-broken", group: "Getting started", title: "My invite link doesn't work", words: "expired used wrong email broken link invite",
    body: <>
      <p>A link stops working when it was already used, after 30 days, or when the person who made it turned it off. It also only works for the email address it was made for.</p>
      <p>Ask the person who invited you for a new link for your email address. If you think it should still work, email <a href="mailto:support@horsegpt.com">support@horsegpt.com</a> with the address you used.</p></> },
  { id: "sign-in", group: "Getting started", title: "Sign in, or forgot your password", words: "login password forgot reset email",
    body: <p>Go to the <Link href="/sign-in">sign-in page</Link> and use the email and password you joined with. Forgot your password? Open <Link href="/forgot-password">Reset your password</Link>, type the email on your account, and we&rsquo;ll send a link to set a new one. We never ask for your old password.</p> },
  { id: "setup", group: "Getting started", title: "Set up your profile", words: "setup questions profile roles rider trainer breeder farm",
    body: <p>After you join, HorseGPT asks a few short questions: what you do with horses, your events and associations, and your horses. Tap an answer or type your own. Every question can be skipped and changed later from <strong>Your profile</strong>.</p> },
  { id: "ask", group: "Getting started", title: "Ask a question", words: "chat question answer source cite number limit",
    body: <>
      <p>Open <strong>Chat</strong>, type your question and tap <strong>Send</strong>. Ask about a horse by its registered name for the best answer.</p>
      <p>Facts from our records come with a small number. Tap it to see where the fact came from. If HorseGPT doesn&rsquo;t know, it says so. For health questions, your vet or farrier has the final word.</p></> },
  { id: "invite", group: "Getting started", title: "Invite someone", words: "invite friend link share text email",
    body: <p>Open <strong>Invite</strong>, type the email address of the person you want to invite and tap <strong>Make invite link</strong>. Send them the link by text or email. You can see when it was opened and when they joined.</p> },
  { id: "horse", group: "Horses and records", title: "Look up a horse and its pedigree", words: "horse pedigree sire dam search registered name",
    body: <p>Open <strong>Horses</strong>, type the registered name (or the first few words of it) and search. Tap a horse to see its pedigree. Blank spots mean that ancestor isn&rsquo;t in our records yet.</p> },
  { id: "add-horse", group: "Horses and records", title: "Add your horse", words: "add horse barn name breed farm page",
    body: <p>Open <strong>Horses</strong> and add a horse, or open your farm page and tap <strong>Add horse</strong>. Type the registered or show name and anything you know: barn name, breed, sex, color, year foaled, sire and dam.</p> },
  { id: "uploads", group: "Horses and records", title: "Add papers, reports and photos", words: "upload paper pdf photo video equistat results registration",
    body: <>
      <p>In chat, tap <strong>+</strong> and pick papers, a PDF, photos or a video. HorseGPT reads them and asks you one question at a time before saving anything.</p>
      <p>Nothing is saved until you answer. Addresses and phone numbers on papers are hidden. Your uploads are private to you.</p></> },
  { id: "pedigree-wrong", group: "Horses and records", title: "Something about a horse is wrong", words: "wrong pedigree mistake fix correct result",
    body: <p>Tell us from the horse&rsquo;s page with <strong>Report</strong>, or <Link href="/support/new?topic=horses">contact support</Link> with the registered name and what looks wrong. A photo of the papers helps. Until we check, the official breed registry has the final word.</p> },
  { id: "plans", group: "Plans and your data", title: "Plans and billing", words: "plan price pay card cancel receipt billing free",
    body: <p>Everyone starts on Free. When paid plans open, you&rsquo;ll manage your card and receipts from <strong>Plans</strong>, and you can cancel there at any time. Nothing is charged before you choose a plan.</p> },
  { id: "data", group: "Plans and your data", title: "Download or delete your data", words: "delete account data export download privacy remove",
    body: <>
      <p>Signed in, open <strong>Help and support</strong>, then <strong>Your data</strong>. You can download your data right away, ask for a full copy, fix something, hide a name, or ask us to delete your account.</p>
      <p>We finish every request within 30 days. You can also email <a href="mailto:support@horsegpt.com">support@horsegpt.com</a>. See the <Link href="/legal/privacy">privacy page</Link>.</p></> },
  { id: "report", group: "Safety", title: "Report something", words: "report fake spam harassment abuse welfare wrong",
    body: <>
      <p>Open the page, horse or member and tap <strong>Report</strong>. Pick a reason, add a note if you like, and send. A person reviews every report.</p>
      <p>See what happened to your reports in <strong>Help and support</strong>, then <strong>Reports and blocks</strong>. If anyone is in danger, call 911 first.</p></> },
  { id: "block", group: "Safety", title: "Block someone", words: "block unblock hide member",
    body: <p>Open their member page and tap <strong>Block</strong>. You won&rsquo;t see their pages or horses, and they aren&rsquo;t told. Unblock any time from <strong>Reports and blocks</strong>.</p> },
  { id: "young-riders", group: "Safety", title: "Young riders", words: "kids children young rider parent minor youth",
    body: <p>Riders of every age use HorseGPT. Rider pages for young riders show initials only, never a full name. Parents can <Link href="/support/new?topic=account">contact support</Link> about their child&rsquo;s account at any time.</p> },
  { id: "install", group: "On your phone", title: "Put HorseGPT on your phone", words: "install app home screen iphone android",
    body: <>
      <p><strong>iPhone (Safari):</strong> open HorseGPT, tap the Share button, then tap <strong>Add to Home Screen</strong>.</p>
      <p><strong>Android (Chrome):</strong> open HorseGPT, tap the menu (three dots), then tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</p>
      <p><Link href="/help/install">Step-by-step install guide</Link></p></> },
  { id: "offline", group: "On your phone", title: "No signal", words: "offline signal internet barn",
    body: <p>With no signal, pages you opened recently still open: your horses and their records, Today, recent chats, the tools and roadside help. Other pages show a plain &ldquo;No signal&rdquo; page until you&rsquo;re back online. A message you were writing to support is kept on your phone until it sends.</p> },
];

export function HelpPage() {
  return (
    <PublicPage className="mx-auto grid max-w-3xl gap-6 px-4 py-8">
      <Logo />
      <div>
        <h1>Help</h1>
        <p className="mt-1 text-muted">Short answers about HorseGPT. Can&rsquo;t find it? A person answers within 2 business days.</p>
      </div>
      <HelpCenter articles={ARTICLES} groups={GROUPS} />
      <section className="grid gap-2 rounded-[16px] border border-line bg-side p-5" aria-labelledby="contact-h">
        <h2 id="contact-h">Still stuck?</h2>
        <p>Signed in? Use <Link href="/support/new">Contact support</Link> and you&rsquo;ll see our reply in the app. Or email <a href="mailto:support@horsegpt.com">support@horsegpt.com</a> and tell us what you tried and what happened.</p>
        <p>Phone app links: <a href="/.well-known/apple-app-site-association">Apple</a> and <a href="/.well-known/assetlinks.json">Android</a>.</p>
      </section>
    </PublicPage>
  );
}
