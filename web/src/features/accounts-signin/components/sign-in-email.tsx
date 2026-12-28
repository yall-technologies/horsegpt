import { Button, ErrorState } from "@core/ui";
import { changeEmail } from "../actions/change-email";
import { myEmail } from "../services/my-email";
import { CareForm } from "./care-form";

/** The email a member signs in with, and changing it. */
export async function SignInEmail() {
  const email = await myEmail();
  return (
    <section id="email" aria-labelledby="h-email" className="grid gap-4 rounded-[16px] border border-line bg-card p-4 md:p-6">
      <h2 id="h-email">Email you sign in with</h2>
      {!email ? <ErrorState title="Your email didn't load" body="Reload the page to try again." /> : (
        <>
          {email.now ? <p className="long-text font-semibold">{email.now}</p> : <p>You haven&rsquo;t added one. With an email you can get back in if you lose your phone.</p>}
          {email.waiting && <p className="notice"><span>Waiting for you to open the links we sent. New email:</span> <span className="long-text font-semibold">{email.waiting}</span></p>}
          <CareForm action={changeEmail}>
            <div className="field"><label htmlFor="new-email">{email.now ? "New email" : "Your email"}</label>
              <input id="new-email" name="email" type="email" required autoComplete="email" className="input" aria-describedby="new-email-hint" />
              <p id="new-email-hint" className="hint">We send a link to confirm it. Nothing changes until you open it.</p></div>
            <Button type="submit" className="w-full sm:w-auto sm:justify-self-start">{email.now ? "Change my email" : "Add my email"}</Button>
          </CareForm>
        </>
      )}
    </section>
  );
}
