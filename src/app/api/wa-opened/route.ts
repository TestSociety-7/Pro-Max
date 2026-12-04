import { markWhatsappOpened } from "@/lib/db";

// The order page tells us it opened WhatsApp with the order message.
// It cannot know if the customer then pressed Send; WhatsApp does not tell websites.
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { ref?: unknown; key?: unknown };
    const ref = typeof body.ref === "string" ? body.ref : "";
    const key = typeof body.key === "string" ? body.key : "";
    if (/^PM-[A-Z0-9]{6}$/.test(ref) && /^[A-Za-z0-9-]{16,64}$/.test(key)) await markWhatsappOpened(ref, key);
  } catch {}
  return new Response(null, { status: 204 });
}
