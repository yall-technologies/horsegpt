import type { Metadata } from "next";
import { Logo } from "@/components/logo";

export const metadata: Metadata = { title: "Privacy" };
export const dynamic = "force-static";

export default function PrivacyPage() {
  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-8 grid gap-5">
      <Logo />
      <p className="notice font-semibold">Draft, under legal review.</p>
      <h1>HorseGPT Privacy Policy</h1>
      <p className="text-muted">Last updated: December 15, 2026. This is a short early version. A fuller version will replace it.</p>

      <section className="grid gap-2" aria-labelledby="who">
        <h2 id="who">Who we are</h2>
        <p>HorseGPT is an invite-only app that answers horse and equine questions and helps people run their horse business. It is operated by Yall Technologies LLC, Wyoming, USA. Contact: <a href="mailto:support@horsegpt.com">support@horsegpt.com</a>.</p>
      </section>

      <section className="grid gap-2" aria-labelledby="collect">
        <h2 id="collect">What we collect</h2>
        <ul className="list-disc pl-6 grid gap-1">
          <li><strong>Account details:</strong> your email address, the name and profile details you enter, and who invited you.</li>
          <li><strong>What you type:</strong> your questions, chats and anything you upload, so the app can answer you and keep your history.</li>
          <li><strong>Usage and error data:</strong> pages and features you use, device and browser type, and crash or error reports, so we can fix and improve the app.</li>
          <li><strong>Payment details:</strong> if you buy a plan, payments are handled by our payment processor. We do not store your full card number.</li>
        </ul>
      </section>

      <section className="grid gap-2" aria-labelledby="use">
        <h2 id="use">How we use it</h2>
        <ul className="list-disc pl-6 grid gap-1">
          <li>To run your account, answer your questions and show your history.</li>
          <li>To send account emails such as invites, receipts and password resets.</li>
          <li>To keep the app safe, stop abuse and fix problems.</li>
          <li>To track invites and referrals tied to your account.</li>
        </ul>
        <p>We do not sell your personal information. We do not use it for third-party advertising.</p>
      </section>

      <section className="grid gap-2" aria-labelledby="helpers">
        <h2 id="helpers">Who helps us run the app</h2>
        <p>We use service providers that process data for us only to run the app: hosting and database (Vercel, Supabase), AI model providers that generate answers to your questions (such as Ollama Cloud and Google Gemini), product analytics (PostHog), error tracking (Sentry), uptime monitoring (Better Stack), email sending (such as Resend), and a payment processor. We may share information if the law requires it.</p>
      </section>

      <section className="grid gap-2" aria-labelledby="keep">
        <h2 id="keep">How long we keep it</h2>
        <p>We keep your data while your account is open. When you delete your account, we delete or de-identify your personal data within 30 days, except what we must keep by law.</p>
      </section>

      <section className="grid gap-2" aria-labelledby="choices">
        <h2 id="choices">Your choices</h2>
        <p>You can see and edit your profile in the app. To get a copy of your data or delete your account and data, email <a href="mailto:support@horsegpt.com">support@horsegpt.com</a>. We will answer within 30 days.</p>
      </section>

      <section className="grid gap-2" aria-labelledby="age">
        <h2 id="age">Age</h2>
        <p>Riders of every age can use HorseGPT. Riders under 13 can only join through an account a parent or guardian sets up and manages, with the parent's consent. We do not knowingly collect data from a child under 13 without that consent. If you think a child gave us data without it, email <a href="mailto:support@horsegpt.com">support@horsegpt.com</a> and we will delete it.</p>
      </section>

      <section className="grid gap-2" aria-labelledby="security">
        <h2 id="security">Security</h2>
        <p>Data is encrypted in transit, and access is limited to people who need it to run the app. No system is perfectly secure.</p>
      </section>

      <section className="grid gap-2" aria-labelledby="changes">
        <h2 id="changes">Changes</h2>
        <p>If we change this policy, we will update the date above and tell you in the app or by email for big changes.</p>
      </section>
    </main>
  );
}
