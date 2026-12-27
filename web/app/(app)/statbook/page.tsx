import { redirect } from "next/navigation";

/** StatBook's old address. The proxy sends it on; this keeps it working without the proxy. */
export default function StatBookPage(): never {
  redirect("/results");
}
