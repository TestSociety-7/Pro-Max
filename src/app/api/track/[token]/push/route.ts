import { createHash } from "node:crypto";
import { deleteCustomerSub, orderByToken, rateLimited, saveCustomerSub } from "@/lib/ops";

export const dynamic = "force-dynamic";

function ipKey(req: Request) {
  const ip = req.headers.get("x-real-ip") || (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";
  return createHash("sha256").update(ip).digest("base64url").slice(0, 16);
}

async function readJson(req: Request): Promise<Record<string, unknown> | null> {
  const text = await req.text().catch(() => "");
  if (!text || text.length > 4000) return null;
  try {
    const v = JSON.parse(text);
    return v && typeof v === "object" ? v : null;
  } catch {
    return null;
  }
}

const bad = (status = 400) => Response.json({ ok: false }, { status });

/** Customer turns on notifications for their own order (proved by the tracking token). */
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (await rateLimited(`push:${ipKey(req)}`, 30, 60 * 60_000).catch(() => false)) return bad(429);
  const o = await orderByToken(token).catch(() => null);
  if (!o) return bad(404);
  const body = await readJson(req);
  const ep = body?.endpoint;
  const keys = body?.keys as { p256dh?: unknown; auth?: unknown } | undefined;
  if (typeof ep !== "string" || !/^https:\/\//.test(ep) || ep.length > 1000) return bad();
  if (typeof keys?.p256dh !== "string" || typeof keys?.auth !== "string" || keys.p256dh.length > 200 || keys.auth.length > 100) return bad();
  const ok = await saveCustomerSub(o.id, ep, JSON.stringify({ endpoint: ep, keys: { p256dh: keys.p256dh, auth: keys.auth } }));
  return ok ? Response.json({ ok: true }) : bad(409);
}

export async function DELETE(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const o = await orderByToken(token).catch(() => null);
  if (!o) return bad(404);
  const body = await readJson(req);
  if (typeof body?.endpoint === "string") await deleteCustomerSub(body.endpoint, o.id);
  return Response.json({ ok: true });
}
