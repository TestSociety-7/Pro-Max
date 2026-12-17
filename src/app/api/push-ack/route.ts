import { bumpPushStat, bumpSiteMessage, rateLimited } from "@/lib/ops";
import { ipKey } from "@/lib/ip";

// The service worker says a broadcast notification was shown on a phone, or tapped.
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { tag?: unknown; kind?: unknown };
    const tag = typeof body.tag === "string" ? body.tag : "";
    const kind = body.kind === "shown" || body.kind === "opened" ? body.kind : null;
    // one phone sends at most a few of these; a flood would only fake the counts
    if (kind && (await rateLimited(`ack:${ipKey(req.headers)}`, 40, 60 * 60_000).catch(() => false))) return new Response(null, { status: 204 });
    if (kind && /^promo-\d{10,16}$/.test(tag)) await bumpPushStat(tag, kind);
    // the same counters for a message shown inside the store
    else if (kind && /^site-\d{10,16}$/.test(tag)) await bumpSiteMessage(tag, kind);
  } catch {}
  return new Response(null, { status: 204 });
}
