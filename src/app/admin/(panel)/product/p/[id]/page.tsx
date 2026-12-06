import { notFound } from "next/navigation";
import { requirePerm } from "@/lib/auth";
import { getCustomProducts } from "@/lib/db";
import { ProductEditor } from "../../../../ProductEditor";
import { ConfirmDelete } from "../../../../ConfirmDelete";
import { deleteCustomProduct } from "../../../../actions";
import { ProductSwitch } from "../../ProductSwitch";

export default async function EditProductPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ added?: string }> }) {
  await requirePerm("products.manage");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const p = (await getCustomProducts()).find((x) => x.id === id);
  if (!p) notFound();
  return (
    <>
      <div className="page-head">
        <div><p className="eyebrow">المحتوى</p><h1>المنتج</h1></div>
      </div>
      <ProductSwitch current={p.id} />
      {sp.added === "1" ? (
        <p className="a-msg a-msg-ok added-note" role="status">
          تمت إضافة المنتج إلى المتجر.{" "}
          <a href={`/?p=${p.id}`} target="_blank" rel="noopener">
            شاهد صفحته ←
          </a>
        </p>
      ) : (
        <p className="lead">
          كل ما تكتبه هنا يظهر في صفحة المتجر فور الحفظ.{" "}
          <a href={`/?p=${p.id}`} target="_blank" rel="noopener">
            شاهد صفحة المنتج
          </a>
        </p>
      )}
      <ProductEditor p={p} />
      <section className="card danger-card" style={{ marginTop: 18 }}>
        <h2>حذف المنتج</h2>
        <p className="a-hint">يُحذف المنتج وصوره من المتجر نهائياً. الطلبات السابقة تبقى كما هي.</p>
        <form action={deleteCustomProduct}>
          <input type="hidden" name="id" value={p.id} />
          <ConfirmDelete label="حذف المنتج" />
        </form>
      </section>
    </>
  );
}
