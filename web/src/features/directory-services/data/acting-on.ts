import "server-only";
import { getBusiness } from "@/lib/directory";
import { getMe } from "@core/supabase/server";
import { ensureListingPage } from "./listing-page";
import { isId } from "./form";
import { text, type FormLike } from "../domain/form-parts";

const LISTING = /^[a-z0-9-]{3,80}$/;

/** The business a form is about. A public listing gets its page the first time a member does something with it. */
export async function pageOf(f: FormLike): Promise<string | null> {
  const id = text(f, "page"), listing = text(f, "listing");
  if (isId(id)) return id;
  if (!LISTING.test(listing) || !(await getMe())) return null;
  const l = await getBusiness(listing).catch(() => null);
  return l && !l.closed ? ensureListingPage(l) : null;
}
