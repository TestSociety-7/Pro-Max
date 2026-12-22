import { actorOf, can, currentStaff } from "@/lib/auth";
import { audit, markCustomerMessaged } from "@/lib/ops";

export const dynamic = "force-dynamic";

/** «رسالة للزبائن» opened a customer's chat (a beacon: the phone switches to WhatsApp at the same moment). */
export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (origin && host && new URL(origin).host !== host) return new Response(null, { status: 403 });
  try {
    const me = await currentStaff();
    if (!me) return new Response(null, { status: 401 });
    if (!can(me, "customers.manage")) return new Response(null, { status: 403 });
    const key = (await req.text()).trim();
    if (!/^\d{4,20}$/.test(key)) return new Response(null, { status: 400 });
    const c = await markCustomerMessaged(key);
    if (c) await audit(await actorOf(me), "customers.whatsapp", c.name, c.phone);
  } catch (err) {
    console.error("customer message mark failed", String((err as Error)?.message ?? err).slice(0, 200));
    return new Response(null, { status: 500 });
  }
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
