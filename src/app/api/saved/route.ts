import { cookies } from "next/headers";
import { randomUUID } from "node:crypto";
import { parseCartEntries, SAVED_COOKIE as COOKIE, SAVED_ID } from "@/lib/cart";
import { ipKey } from "@/lib/ip";
import { getSaved, putSaved, rateLimited } from "@/lib/ops";
import { pushEndpoint, sameOrigin } from "@/lib/request";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
const idOf = async () => {
  const v = (await cookies()).get(COOKIE)?.value ?? "";
  return SAVED_ID.test(v) ? v : "";
};

/** What the store kept for this phone: its cart and favourites. */
export async function GET() {
  const id = await idOf();
  const data = id ? await getSaved(id).catch(() => "") : "";
  return new Response(data || "{}", { headers: { ...NO_STORE, "content-type": "application/json" } });
}

/** Keep the cart and favourites of this phone. A cookie set by the server stays much longer than the page's own storage. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return new Response(null, { status: 403 });
  try {
    if (await rateLimited(`saved:${ipKey(req.headers)}`, 600, 60 * 60_000).catch(() => false)) return new Response(null, { status: 429 });
    const text = await req.text();
    if (text.length > 6000) return new Response(null, { status: 413 });
    const b = JSON.parse(text) as { cart?: unknown; favs?: unknown; ep?: unknown };
    const cart = parseCartEntries(JSON.stringify(b.cart ?? [])) ?? [];
    const favs = Array.isArray(b.favs) ? b.favs.filter((k) => typeof k === "string" && /^[a-z0-9]{2,24}$/.test(k)).slice(0, 100) : [];
    const id = (await idOf()) || randomUUID();
    await putSaved(id, cart, favs, pushEndpoint(b.ep));
    (await cookies()).set(COOKIE, id, { path: "/", maxAge: 34_560_000, httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" && new URL(req.url).hostname !== "localhost" });
    return new Response(null, { status: 204, headers: NO_STORE });
  } catch {
    return new Response(null, { status: 400 });
  }
}
