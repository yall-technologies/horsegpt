import { phoneShown, telHref } from "../domain/phone";

const LINK = "inline-flex min-h-12 min-w-0 items-center underline long-text";

/** Phone and email as links, only the ones we were given. */
export const ContactLinks = ({ phone, email }: { phone: string | null; email: string | null }) =>
  phone || email ? (
    <p className="flex flex-wrap gap-x-5">
      {phone && <a href={telHref(phone)} className={LINK}>{phoneShown(phone)}</a>}
      {email && <a href={`mailto:${email}`} className={LINK}>{email}</a>}
    </p>
  ) : null;
