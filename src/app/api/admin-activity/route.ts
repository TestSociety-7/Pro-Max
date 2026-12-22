import { actorOf, currentStaff } from "@/lib/auth";
import { auditActivity, type Activity } from "@/lib/ops";

export const dynamic = "force-dynamic";

const KINDS = new Set(["open", "press", "change", "search", "call", "whatsapp"]);
const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** What a signed-in account opened, pressed, chose or searched in the panel, in small batches (ActivityLog.tsx). */
export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (origin && host && new URL(origin).host !== host) return new Response(null, { status: 403 });

  let list: unknown;
  try {
    const raw = await req.text();
    if (raw.length > 20_000) return new Response(null, { status: 413 });
    list = JSON.parse(raw);
  } catch {
    return new Response(null, { status: 400 });
  }
  if (!Array.isArray(list)) return new Response(null, { status: 400 });

  try {
    const me = await currentStaff();
    if (!me) return new Response(null, { status: 401 });
    const now = Date.now();
    const events: Activity[] = [];
    for (const e of list.slice(0, 40) as Record<string, unknown>[]) {
      const kind = text(e?.k, 10);
      const path = text(e?.p, 200);
      if (!KINDS.has(kind) || !/^\/admin(\/|$)/.test(path)) continue;
      const ago = Math.min(Math.max(Number(e.ago) || 0, 0), 10 * 60_000);
      events.push({ kind: kind as Activity["kind"], at: new Date(now - ago).toISOString(), path, label: text(e.l, 120), orderId: Number.isInteger(e.o) && Number(e.o) > 0 ? Number(e.o) : 0 });
    }
    if (events.length) await auditActivity(await actorOf(me), events);
  } catch (err) {
    console.error("admin activity failed", String((err as Error)?.message ?? err).slice(0, 200));
  }
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
