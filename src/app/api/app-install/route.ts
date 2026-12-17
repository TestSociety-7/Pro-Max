import { rateLimited, recordAppInstall } from "@/lib/ops";
import { ipKey } from "@/lib/ip";

// The store was opened from the home-screen icon on this phone (anonymous random id, no personal data).
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { id?: unknown; platform?: unknown };
    const id = typeof body.id === "string" ? body.id : "";
    const platform = body.platform === "ios" || body.platform === "android" ? body.platform : "other";
    // a few phones per address at most, so the count cannot be inflated by a script
    if (/^[a-f0-9]{32}$/.test(id) && !(await rateLimited(`install:${ipKey(req.headers)}`, 5, 24 * 3600_000).catch(() => false))) await recordAppInstall(id, platform);
  } catch {}
  return new Response(null, { status: 204 });
}
