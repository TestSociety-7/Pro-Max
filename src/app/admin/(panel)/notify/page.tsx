import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { getCustomProducts, getProduct, getRack } from "@/lib/db";
import { countAppInstalls, countCustomerDevices, listPushStats } from "@/lib/ops";
import { countAdminDevices } from "@/lib/push";
import { CUT_PHOTOS, mediaUrl } from "@/lib/content";
import { NotifyComposer } from "../../NotifyComposer";

export const maxDuration = 60;

/** Developer only (person 2026-12-11): type a notification and send it to every customer who allowed notifications. */
export default async function NotifyPage() {
  const me = await requireStaff();
  if (me.role !== "developer") redirect("/admin");
  const [customers, admins, salad, rack, extras, installs, history] = await Promise.all([
    countCustomerDevices().catch(() => 0),
    countAdminDevices(),
    getProduct(),
    getRack(),
    getCustomProducts(),
    countAppInstalls().catch(() => ({ total: 0, ios: 0, android: 0 })),
    listPushStats().catch(() => []),
  ]);
  const links = [
    { url: "/", name: "الصفحة الرئيسية", img: "" },
    ...extras.filter((p) => p.enabled).map((p) => ({ url: `/?p=${p.id}`, name: p.name || "منتج", img: CUT_PHOTOS[p.id] ? CUT_PHOTOS[p.id] : p.images[0] ? mediaUrl(p.images[0].thumb) : "" })),
    ...(rack.enabled ? [{ url: "/?p=rack", name: rack.name || "منشر الغسيل", img: "/product/rack/cut-open-700.webp" }] : []),
    { url: "/?p=salad", name: salad.name || "ماكنة السلطة", img: "/product/cut-black-700.webp" },
  ];
  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">للمطوّر فقط</p>
          <h1>إرسال إشعار للزبائن</h1>
        </div>
      </div>
      <NotifyComposer customers={customers} admins={admins} links={links} installs={installs} history={history} />
    </>
  );
}
