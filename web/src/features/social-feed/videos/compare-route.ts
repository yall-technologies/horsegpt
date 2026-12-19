import { NextResponse } from "next/server";
import { isUuid } from "../domain/social-core";

// "Compare with" form: takes a video address or id and opens both side by side.
export function videoCompareGet(req: Request) {
  const u = new URL(req.url);
  const a = u.searchParams.get("a") ?? "";
  const b = (u.searchParams.get("b") ?? "").trim().replace(/^.*\/videos\//, "").replace(/[/?#].*$/, "");
  if (!isUuid(a)) return NextResponse.redirect(new URL("/videos", u));
  return NextResponse.redirect(new URL(isUuid(b) ? `/videos/${a}?with=${b}` : `/videos/${a}`, u));
}
