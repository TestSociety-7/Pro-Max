import { pushSub } from "@/lib/request";
import { getI18n } from "@/lib/i18n/server";
import { ipKey } from "@/lib/ip";
import { rateLimited, saveNotifAnswer, saveVisitorSub, type NotifAnswer } from "@/lib/ops";
import { vapidPublicKey } from "@/lib/push";

export const dynamic = "force-dynamic";

const ANSWERS: NotifAnswer[] = ["yes", "no", "denied", "ios", "unsupported"];

/** The key the phone needs to subscribe (asked only when the customer says «نعم»). */
export async function GET() {
  const key = await vapidPublicKey().catch(() => "");
  return Response.json({ key }, { headers: { "Cache-Control": "no-store" } });
}

/**
 * A customer answered «تفعيل الإشعارات؟» on entering the store (person 2026-12-18).
 * Body: { device, answer, platform, sub? } — sub only when the phone actually subscribed.
 */
export async function POST(req: Request) {
  try {
    if (await rateLimited(`optin:${ipKey(req.headers)}`, 200, 60 * 60_000).catch(() => false)) return new Response(null, { status: 429 });
    const text = await req.text();
    if (text.length > 4000) return new Response(null, { status: 400 });
    const b = JSON.parse(text) as { device?: unknown; answer?: unknown; platform?: unknown; sub?: unknown };
    const device = typeof b.device === "string" && /^[a-f0-9]{32}$/.test(b.device) ? b.device : "";
    const answer = ANSWERS.find((a) => a === b.answer);
    if (!device || !answer) return new Response(null, { status: 400 });
    const platform = b.platform === "ios" || b.platform === "android" ? b.platform : "other";
    let final = answer;
    if (answer === "yes") {
      // a "yes" counts only with a real subscription from Apple / Google
      const sub = pushSub(b.sub);
      if (sub) await saveVisitorSub(sub.endpoint, JSON.stringify({ ...sub, lang: (await getI18n()).lang }));
      else final = "unsupported";
    }
    await saveNotifAnswer(device, final, platform);
    return Response.json({ ok: true });
  } catch {
    return new Response(null, { status: 400 });
  }
}
