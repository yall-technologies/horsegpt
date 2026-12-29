import { CookieNotice } from "./cookie-notice";
import { NotFoundWords } from "./not-found-words";

/** For a signed-in member: the menu stays. The cookie notice sits under the words, and Ask AI stays in the top bar. */
export function MemberNotFound() {
  return (
    <div className="grid gap-6">
      <div className="mx-auto grid max-w-md gap-4 py-10"><NotFoundWords /></div>
      <CookieNotice />
    </div>
  );
}
