import { bumpPushStat } from "@/lib/ops";

// The service worker says a broadcast notification was shown on a phone, or tapped.
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { tag?: unknown; kind?: unknown };
    const tag = typeof body.tag === "string" ? body.tag : "";
    if (/^promo-\d{10,16}$/.test(tag) && (body.kind === "shown" || body.kind === "opened")) await bumpPushStat(tag, body.kind);
  } catch {}
  return new Response(null, { status: 204 });
}
