import { bumpPushStat, bumpSiteMessage } from "@/lib/ops";

// The service worker says a broadcast notification was shown on a phone, or tapped.
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { tag?: unknown; kind?: unknown };
    const tag = typeof body.tag === "string" ? body.tag : "";
    const kind = body.kind === "shown" || body.kind === "opened" ? body.kind : null;
    if (kind && /^promo-\d{10,16}$/.test(tag)) await bumpPushStat(tag, kind);
    // the same counters for a message shown inside the store
    else if (kind && /^site-\d{10,16}$/.test(tag)) await bumpSiteMessage(tag, kind);
  } catch {}
  return new Response(null, { status: 204 });
}
