import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { countLiveVisitors, getCustomProducts, getProduct, getRack } from "@/lib/db";
import { activeSiteMessage, countAppInstalls, listPushStats, listSiteMessages, notifAnswerStats } from "@/lib/ops";
import { countAdminDevices, customerAudience } from "@/lib/push";
import { CUT_PHOTOS, mediaUrl } from "@/lib/content";
import { NotifyComposer } from "../../NotifyComposer";

export const maxDuration = 60;

/** Developer only (person 2026-12-11): type a notification and send it to every customer who allowed notifications. */
export default async function NotifyPage() {
  const me = await requireStaff();
  if (me.role !== "developer") redirect("/admin");
  const [audience, admins, salad, rack, extras, installs, history, siteHistory, active, live, answers] = await Promise.all([
    customerAudience(),
    countAdminDevices(),
    getProduct(),
    getRack(),
    getCustomProducts(),
    countAppInstalls().catch(() => ({ total: 0, ios: 0, android: 0 })),
    listPushStats().catch(() => []),
    listSiteMessages().catch(() => []),
    activeSiteMessage().catch(() => null),
    countLiveVisitors().catch(() => ({ total: 0, ordering: 0 })),
    notifAnswerStats().catch(() => ({ asked: 0, yes: 0, no: 0, denied: 0, ios: 0, unsupported: 0, today: { yes: 0, no: 0 } })),
  ]);
  const links = [
    { url: "/", name: "الصفحة الرئيسية", img: "", price: 0, old: 0, free: false },
    ...extras.filter((p) => p.enabled).map((p) => ({ url: `/?p=${p.id}`, name: p.name || "منتج", img: CUT_PHOTOS[p.id] ? CUT_PHOTOS[p.id] : p.images[0] ? mediaUrl(p.images[0].thumb) : "", price: p.price, old: p.compareAtPrice ?? 0, free: p.includesDelivery })),
    ...(rack.enabled ? [{ url: "/?p=rack", name: rack.name || "منشر الغسيل", img: "/product/rack/cut-open-700.webp", price: rack.price, old: rack.compareAtPrice, free: rack.includesDelivery }] : []),
    { url: "/?p=salad", name: salad.name || "ماكنة السلطة", img: "/product/cut-black-700.webp", price: salad.price, old: salad.compareAtPrice, free: false },
  ];
  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">للمطوّر فقط</p>
          <h1>إرسال إشعار ورسائل</h1>
        </div>
      </div>
      <NotifyComposer customers={audience.total} audience={audience} admins={admins} links={links} installs={installs} history={history} siteHistory={siteHistory} activeId={active?.id ?? null} live={live} answers={answers} />
    </>
  );
}
