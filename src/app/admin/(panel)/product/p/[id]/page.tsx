import { notFound } from "next/navigation";
import { requirePerm } from "@/lib/auth";
import { getCustomProducts, getShelf } from "@/lib/db";
import { isBuiltin } from "@/lib/content";
import { ProductEditor } from "../../../../ProductEditor";
import { ConfirmDelete } from "../../../../ConfirmDelete";
import { deleteCustomProduct } from "../../../../actions";
import { ProductSwitch } from "../../ProductSwitch";

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePerm("products.manage");
  const { id } = await params;
  const [list, shelf] = await Promise.all([getCustomProducts(), getShelf()]);
  const p = list.find((x) => x.id === id);
  if (!p) notFound();
  return (
    <>
      <div className="page-head">
        <div><p className="eyebrow">المحتوى</p><h1>{p.name || "المنتج"}</h1></div>
      </div>
      <ProductSwitch current={p.id} />
      <p className="lead">
        كل تغيير يظهر في المتجر فور الحفظ.{" "}
        <a href={`/?p=${p.id}`} target="_blank" rel="noopener">
          شاهد صفحة المنتج
        </a>
      </p>
      <ProductEditor p={p} shelf={shelf} />
      {!isBuiltin(p.id) && (
      <section className="card danger-card" style={{ marginTop: 18 }}>
        <h2>حذف المنتج</h2>
        <p className="a-hint">يُحذف المنتج وصوره من المتجر نهائياً. الطلبات السابقة تبقى كما هي.</p>
        <form action={deleteCustomProduct}>
          <input type="hidden" name="id" value={p.id} />
          <ConfirmDelete label="حذف المنتج" />
        </form>
      </section>
      )}
    </>
  );
}
