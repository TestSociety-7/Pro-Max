import { requirePerm } from "@/lib/auth";
import { newCustomProduct } from "@/lib/content";
import { getShelf } from "@/lib/db";
import { ProductEditor } from "../../../ProductEditor";
import { ProductSwitch } from "../ProductSwitch";

export default async function NewProductPage() {
  await requirePerm("products.manage");
  const shelf = await getShelf();
  return (
    <>
      <div className="page-head">
        <div><p className="eyebrow">المحتوى</p><h1>إضافة منتج</h1></div>
      </div>
      <ProductSwitch current="new" />
      <p className="lead">صورة واسم وسعر تكفي. الخلفية والتصميم تلقائياً مثل باقي المنتجات.</p>
      <ProductEditor p={newCustomProduct()} shelf={shelf} />
    </>
  );
}
