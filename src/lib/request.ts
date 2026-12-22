import "server-only";

/** False when another website sent this request from a visitor's browser. */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.get("host");
  } catch {
    return false;
  }
}

// The push services of Chrome / Android, iPhone / Safari, Firefox and Edge. The server calls the
// saved address by itself, so an address anywhere else is refused.
const PUSH_HOST = /^(?:(?:fcm|android)\.googleapis\.com|(?:[\w-]+\.)*push\.apple\.com|(?:[\w-]+\.)*push\.services\.mozilla\.com|(?:[\w-]+\.)*notify\.windows\.com)$/;

/** A phone's push subscription, checked and without anything extra. null = not a real one. */
export function pushSub(v: unknown): { endpoint: string; keys: { p256dh: string; auth: string } } | null {
  const s = v as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null | undefined;
  const { endpoint, keys } = s ?? {};
  if (typeof endpoint !== "string" || endpoint.length > 1000 || typeof keys?.p256dh !== "string" || typeof keys.auth !== "string") return null;
  if (keys.p256dh.length > 200 || keys.auth.length > 100) return null;
  try {
    const u = new URL(endpoint);
    if (u.protocol !== "https:" || u.port || !PUSH_HOST.test(u.hostname)) return null;
  } catch {
    return null;
  }
  return { endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } };
}
