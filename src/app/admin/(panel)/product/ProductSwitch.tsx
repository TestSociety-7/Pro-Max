import Link from "next/link";
import { IcPlus } from "../../icons";

/** Back to the list of all products, and a shortcut to add another one. */
export async function ProductSwitch({ current }: { current: string }) {
  return (
    <nav className="product-back" aria-label="المنتجات">
      <Link href="/admin/products" className="pb-back">
        › كل المنتجات
      </Link>
      {current !== "new" && (
        <Link href="/admin/product/new" className="pb-add">
          <IcPlus /> إضافة منتج
        </Link>
      )}
    </nav>
  );
}
