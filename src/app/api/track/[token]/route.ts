import { listOrderEvents, orderByToken, trackVersion } from "@/lib/ops";

export const dynamic = "force-dynamic";

/** The tracking page asks every few seconds whether its order changed. Only the token's own order. */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const o = await orderByToken(token).catch(() => null);
  if (!o) return Response.json({ error: "not_found" }, { status: 404, headers: { "cache-control": "no-store" } });
  const [v, events] = await Promise.all([trackVersion(o.id), listOrderEvents(o.id, true)]);
  const last = events[events.length - 1];
  return Response.json({ v, text: last?.publicText ?? "" }, { headers: { "cache-control": "no-store" } });
}
