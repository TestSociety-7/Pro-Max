import { createHash } from "node:crypto";
import { rateLimited, tokenForShortCode } from "@/lib/ops";

export const dynamic = "force-dynamic";

/** Short tracking link: /t/<code> → the order's private tracking page. */
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const ip = req.headers.get("x-real-ip") || (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";
  const key = createHash("sha256").update(ip).digest("base64url").slice(0, 16);
  // guessing codes is pointless: few tries per visitor
  if (await rateLimited(`short:${key}`, 40, 15 * 60_000).catch(() => false)) return new Response("محاولات كثيرة، حاول لاحقاً.", { status: 429, headers: { "content-type": "text/plain; charset=utf-8" } });
  const token = await tokenForShortCode(code).catch(() => null);
  const to = new URL(token ? `/track/${token}` : "/track", req.url);
  return Response.redirect(to, 302);
}
