import { listOrderEvents, orderByToken, TRACK_TOKEN_RE } from "@/lib/ops";
import { STATUS_LABEL, flowStep, formatMoney } from "@/lib/content";
import { getI18n } from "@/lib/i18n/server";
import { orderAgain, orderPics } from "@/lib/stock";

export const dynamic = "force-dynamic";

/** «طلباتي»: the phone sends the tracking tokens it saved; only those orders come back. */
export async function POST(req: Request) {
  const text = await req.text().catch(() => "");
  let tokens: string[] = [];
  try {
    const v = JSON.parse(text.slice(0, 4000));
    if (Array.isArray(v?.tokens)) tokens = v.tokens.filter((t: unknown) => typeof t === "string" && TRACK_TOKEN_RE.test(t)).slice(0, 20);
  } catch {
    return Response.json({ orders: [] }, { status: 400 });
  }
  const found = (await Promise.all(tokens.map(async (t) => ({ t, o: await orderByToken(t).catch(() => null) })))).filter((x) => x.o);
  const { locale } = await getI18n();
  const pics = await orderPics(found.map((x) => x.o!)).catch(() => new Map());
  const again = await orderAgain(found.map((x) => x.o!)).catch(() => new Map());
  const orders = await Promise.all(
    found.map(async ({ t, o: oo }) => {
      const o = oo!;
      const ev = await listOrderEvents(o.id, true).catch(() => []);
      return {
        t,
        ref: o.ref,
        status: o.status,
        statusLabel: STATUS_LABEL[o.status],
        step: flowStep(o.status),
        pics: pics.get(o.id) ?? [],
        again: again.get(o.id),
        product: o.productName,
        quantity: o.quantity,
        total: formatMoney(o.totalCents, o.currency, locale),
        createdAt: o.createdAt,
        text: ev[ev.length - 1]?.publicText.split("\n")[0] ?? "",
      };
    }),
  );
  return Response.json({ orders: orders.filter(Boolean) }, { headers: { "cache-control": "no-store" } });
}
