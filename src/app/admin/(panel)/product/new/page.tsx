import { requirePerm } from "@/lib/auth";
import { newCustomProduct } from "@/lib/content";
import { ProductEditor } from "../../../ProductEditor";
import { ProductSwitch } from "../ProductSwitch";

export default async function NewProductPage() {
  await requirePerm("products.manage");
  return (
    <>
      <div className="page-head">
        <div><p className="eyebrow">المحتوى</p><h1>إضافة منتج</h1></div>
      </div>
      <ProductSwitch current="new" />
      <p className="lead">أضف الصور والاسم والسعر والوصف، ثم اضغط «إضافة المنتج إلى المتجر». يظهر المنتج فوراً بصفحة خاصة بنفس تصميم باقي المنتجات، وفي اختيار المنتج عند الطلب.</p>
      <ProductEditor p={newCustomProduct()} />
    </>
  );
}
