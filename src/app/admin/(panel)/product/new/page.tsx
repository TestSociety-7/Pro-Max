import { requirePerm } from "@/lib/auth";
import { getShelf } from "@/lib/db";
import { newCustomProduct } from "@/lib/content";
import { ProductForm } from "../../../ProductForm";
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
      <ProductForm p={newCustomProduct()} shelf={shelf} />
    </>
  );
}
