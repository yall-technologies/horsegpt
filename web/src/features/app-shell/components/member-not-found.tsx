import { NotFoundWords } from "./not-found-words";

/** For a signed-in member: the menu stays, and the public footer and cookie notice stay out of the way of the Ask AI button. */
export const MemberNotFound = () => <div className="mx-auto grid max-w-md gap-4 py-10"><NotFoundWords /></div>;
