import Link from "next/link";
import { getCustomProducts } from "@/lib/db";
import { mediaUrl } from "@/lib/content";
import { IcPlus } from "../../icons";

/** Picks which product the page edits, and adds a new one. */
export async function ProductSwitch({ current }: { current: string }) {
  const extras = await getCustomProducts().catch(() => []);
  return (
    <nav className={`product-switch${extras.length || current === "new" ? " many" : ""}`} aria-label="اختر المنتج">
      <Link href="/admin/product" aria-current={current === "salad" ? "page" : undefined}>
        ماكنة السلطة
      </Link>
      <Link href="/admin/product/rack" aria-current={current === "rack" ? "page" : undefined}>
        منشر الغسيل
      </Link>
      {extras.map((p) => (
        <Link key={p.id} href={`/admin/product/p/${p.id}`} aria-current={current === p.id ? "page" : undefined} className={p.enabled ? undefined : "is-off"}>
          {p.images[0] && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={mediaUrl(p.images[0].thumb)} alt="" width={22} height={22} />
          )}
          {p.name || "منتج بدون اسم"}
        </Link>
      ))}
      <Link href="/admin/product/new" aria-current={current === "new" ? "page" : undefined} className="ps-add">
        <IcPlus /> إضافة منتج
      </Link>
    </nav>
  );
}
