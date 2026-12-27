import { Facts } from "@/components/land/facts";
import type { Foster } from "../services/rows";

const LINK = "inline-flex min-h-12 items-center font-semibold underline long-text";
/** Where a foster home is and how to reach it: one tap to call or write. */
export const FosterContact = ({ f }: { f: Foster }) => (
  <>
    {(f.city || f.state) && <p className="text-[15px] text-muted long-text"><Facts parts={[f.city, f.state]} /></p>}
    {(f.phone || f.email) && <p className="flex flex-wrap gap-x-4">{f.phone && <a href={`tel:${f.phone.replace(/[^+\d]/g, "")}`} className={LINK}>{f.phone}</a>}{f.email && <a href={`mailto:${f.email}`} className={LINK}>{f.email}</a>}</p>}
  </>
);
