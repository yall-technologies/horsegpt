import { noteThroughLink, openLink } from "@features/horse-health/server";

// A shared care report for someone without an account. Under /api so no sign-in is asked for; the link itself is the key.
export const dynamic = "force-dynamic";
type Params = { params: Promise<{ token: string }> };

export async function GET(req: Request, { params }: Params) { return openLink(req, (await params).token); }
export async function POST(req: Request, { params }: Params) { return noteThroughLink(req, (await params).token); }
