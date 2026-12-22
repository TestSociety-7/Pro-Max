import { pushSub } from "@/lib/request";
import { getI18n } from "@/lib/i18n/server";
import { ipKey } from "@/lib/ip";
import { deleteCustomerSub, orderByToken, rateLimited, saveCustomerSub } from "@/lib/ops";

export const dynamic = "force-dynamic";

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
  if (await rateLimited(`push:${ipKey(req.headers)}`, 300, 60 * 60_000).catch(() => false)) return bad(429);
  const o = await orderByToken(token).catch(() => null);
  if (!o) return bad(404);
  const sub = pushSub(await readJson(req));
  if (!sub) return bad();
  const ok = await saveCustomerSub(o.id, sub.endpoint, JSON.stringify({ ...sub, lang: (await getI18n()).lang }));
  return ok ? Response.json({ ok: true }) : bad(409);
}

export async function DELETE(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const o = await orderByToken(token).catch(() => null);
  if (!o) return bad(404);
  const body = await readJson(req);
  if (typeof body?.endpoint === "string") await deleteCustomerSub(body.endpoint);
  return Response.json({ ok: true });
}
