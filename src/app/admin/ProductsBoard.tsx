"use client";
/* eslint-disable @next/next/no-img-element */
// Every product on one screen (person 2026-12-22): show / hide, in stock / sold out, price,
// category, banner and order with one tap, saved at once. New products come from «إضافة منتج».

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { CATEGORY_ICONS, MAX_CATEGORIES, type Category, type CategoryIcon as IconName } from "@/lib/content";
import { CategoryIcon } from "../(store)/icons";
import { patchProduct, saveCategories, saveProductOrder, type BoardResult, type ProductPatch } from "./product-actions";
import { CopyOrder } from "./CopyOrder";
import { IcPlus, IcSearch, IcTrash } from "./icons";

export type BoardRow = {
  key: string;
  name: string;
  img: string;
  cut: boolean;
  price: number;
  /** an offer sets the price customers see (salad maker) */
  offer: number;
  /** price while a quick discount runs, 0 = none */
  sale: number;
  shown: boolean;
  out: boolean;
  cat: string;
  banner: boolean;
  edit: string;
};
type Filter = "all" | "on" | "off" | "out";
const ICON_NAME: Record<IconName, string> = { kitchen: "مطبخ", clean: "تنظيف", laundry: "غسيل", home: "بيت", electric: "كهرباء", beauty: "عناية", kids: "أطفال", tools: "أدوات", gift: "هدايا", tag: "عام" };
const same = (r: BoardRow, f: Filter) => (f === "all" ? true : f === "on" ? r.shown : f === "off" ? !r.shown : r.out);

export function ProductsBoard({ rows: initial, cats: initialCats }: { rows: BoardRow[]; cats: Category[] }) {
  const [rows, setRows] = useState(initial);
  const [cats, setCats] = useState(initialCats);
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState("");
  const [note, setNote] = useState<{ ok: boolean; text: string; n: number } | null>(null);
  // the server's list wins whenever the page is loaded again
  useEffect(() => setRows(initial), [initial]);
  useEffect(() => setCats(initialCats), [initialCats]);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), note.ok ? 2200 : 6000);
    return () => clearTimeout(t);
  }, [note]);
  const say = (ok: boolean, text: string) => setNote((x) => ({ ok, text, n: (x?.n ?? 0) + 1 }));

  /** The screen changes at once; if saving fails it goes back and says why. */
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const save = (send: () => Promise<BoardResult>, undo: () => void, done: string) => {
    queue.current = queue.current.then(async () => {
      const r = await send().catch((): BoardResult => ({ ok: false, message: "لا يوجد اتصال. لم يُحفظ التغيير." }));
      if (!r.ok) undo();
      say(r.ok, r.ok ? done : (r.message ?? "تعذّر الحفظ."));
    });
  };
  const patch = (r: BoardRow, p: ProductPatch, view: Partial<BoardRow>, done: string) => {
    const before = Object.fromEntries(Object.keys(view).map((k) => [k, r[k as keyof BoardRow]])) as Partial<BoardRow>;
    const put = (v: Partial<BoardRow>) => setRows((x) => x.map((y) => (y.key === r.key ? { ...y, ...v } : y)));
    put(view);
    save(() => patchProduct(r.key, p), () => put(before), done);
  };

  const list = useMemo(() => rows.filter((r) => same(r, filter) && r.name.toLowerCase().includes(q.trim().toLowerCase())), [rows, filter, q]);
  const move = (r: BoardRow, to: "first" | -1 | 1) => {
    const before = rows;
    const next = rows.filter((x) => x.key !== r.key);
    if (to === "first") next.unshift(r);
    else {
      // jump over the neighbour that is on screen, so moving works with a filter on too
      const near = list[list.indexOf(r) + to];
      if (!near) return;
      next.splice(next.indexOf(near) + (to === 1 ? 1 : 0), 0, r);
    }
    setRows(next);
    save(() => saveProductOrder(next.map((x) => x.key)), () => setRows(before), `«${r.name}» صار رقم ${next.indexOf(r) + 1} في المتجر`);
  };
  const n = (f: Filter) => rows.filter((r) => same(r, f)).length;

  return (
    <>
      <Categories
        cats={cats}
        count={(id) => rows.filter((r) => r.cat === id).length}
        onSave={(next, done) => {
          const before = cats;
          setCats(next);
          save(
            async () => {
              const r = await saveCategories(next);
              if (r.ok && r.cats) setCats(r.cats);
              return r;
            },
            () => setCats(before),
            done,
          );
        }}
      />

      <div className="bd-tools">
        <label className="search bd-search">
          <IcSearch />
          <span className="sr-only">ابحث عن منتج</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث باسم المنتج" enterKeyHint="search" data-logged />
        </label>
        <div className="chips" role="tablist" aria-label="تصفية المنتجات">
          {(
            [
              ["all", "الكل"],
              ["on", "ظاهر"],
              ["off", "مخفي"],
              ["out", "نفدت الكمية"],
            ] as const
          ).map(([f, label]) => (
            <button key={f} type="button" role="tab" className="bd-chip" aria-selected={filter === f} onClick={() => setFilter(f)}>
              {label} <span>{n(f)}</span>
            </button>
          ))}
        </div>
      </div>

      {list.length ? (
        <ul className="bd-list">
          {list.map((r, i) => (
            <li key={r.key} className={`bd-card${r.shown ? "" : " is-off"}${r.out ? " is-out" : ""}`}>
              <div className="bd-main">
                <Link href={r.edit} className={`st${r.cut ? "" : " is-photo"}`} aria-label={`تعديل ${r.name}`}>
                  {r.img && <img src={r.img} alt="" loading="lazy" decoding="async" />}
                </Link>
                <div className="bd-info">
                  <Link href={r.edit} className="bd-name">
                    {r.name}
                  </Link>
                  {r.offer ? (
                    <Link href="/admin/offers" className="bd-offer">
                      {r.offer} ₪ <small>من العرض</small>
                    </Link>
                  ) : (
                    <Price r={r} onSave={(price) => patch(r, { price }, { price }, `السعر الآن ${price} ₪`)} />
                  )}
                  {!r.offer && r.sale > 0 && r.sale < r.price && (
                    <Link href="/admin/offers" className="bd-sale">
                      الآن {r.sale} ₪ بالتخفيض
                    </Link>
                  )}
                  <small className="bd-cat">{cats.find((c) => c.id === r.cat)?.name ?? "بدون قسم"}</small>
                </div>
                <button type="button" className="bd-more" aria-expanded={open === r.key} aria-label={`خيارات ${r.name}`} onClick={() => setOpen((x) => (x === r.key ? "" : r.key))}>
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </button>
              </div>
              <div className="bd-switches">
                <label className="switch">
                  <input type="checkbox" checked={r.shown} onChange={(e) => patch(r, { shown: e.target.checked }, { shown: e.target.checked }, e.target.checked ? `«${r.name}» ظاهر في المتجر` : `«${r.name}» مخفي عن الزبائن`)} />
                  <span aria-hidden />
                  {r.shown ? "ظاهر" : "مخفي"}
                </label>
                <label className="switch">
                  <input type="checkbox" checked={!r.out} onChange={(e) => patch(r, { available: e.target.checked }, { out: !e.target.checked }, e.target.checked ? `«${r.name}» متوفر للطلب` : `«${r.name}» نفدت كميته`)} />
                  <span aria-hidden />
                  {r.out ? "نفدت الكمية" : "متوفر"}
                </label>
              </div>
              {open === r.key && (
                <div className="bd-extra">
                  <label className="bd-row">
                    القسم
                    <select value={cats.some((c) => c.id === r.cat) ? r.cat : ""} onChange={(e) => patch(r, { cat: e.target.value }, { cat: e.target.value }, "تم تغيير القسم")}>
                      <option value="">بدون قسم</option>
                      {cats.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="switch bd-row">
                    يظهر في البانر الكبير
                    <input type="checkbox" checked={r.banner} onChange={(e) => patch(r, { banner: e.target.checked }, { banner: e.target.checked }, e.target.checked ? "يظهر في البانر" : "خارج البانر")} />
                    <span aria-hidden />
                  </label>
                  <div className="bd-row">
                    الترتيب
                    <span className="bd-order">
                      <button type="button" disabled={rows[0].key === r.key} onClick={() => move(r, "first")}>
                        الأول
                      </button>
                      <button type="button" disabled={i === 0} onClick={() => move(r, -1)} aria-label="لفوق">
                        ↑
                      </button>
                      <button type="button" disabled={i === list.length - 1} onClick={() => move(r, 1)} aria-label="لتحت">
                        ↓
                      </button>
                    </span>
                  </div>
                  <div className="bd-links">
                    <Link href={r.edit} className="a-btn a-btn-primary">
                      تعديل الصور والوصف
                    </Link>
                    {r.shown && (
                      <a href={`/?p=${r.key}`} target="_blank" rel="noopener" className="a-btn">
                        شاهده في المتجر
                      </a>
                    )}
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <div className="empty">
          <h2>لا توجد منتجات هنا</h2>
          <p>
            <button
              type="button"
              className="a-btn"
              onClick={() => {
                setQ("");
                setFilter("all");
              }}
            >
              اعرض كل المنتجات
            </button>
          </p>
        </div>
      )}
      {note && (
        <p key={note.n} className={`bd-note${note.ok ? "" : " is-err"}`} role={note.ok ? "status" : "alert"}>
          {note.text}
        </p>
      )}
    </>
  );
}

/** The price is a button; tapping it turns it into a field with «حفظ». */
function Price({ r, onSave }: { r: BoardRow; onSave: (n: number) => void }) {
  const [v, setV] = useState<string | null>(null);
  if (v === null)
    return (
      <button type="button" className="bd-price" onClick={() => setV(r.price ? String(r.price) : "")} aria-label={`تعديل سعر ${r.name}`}>
        {r.price ? `${r.price} ₪` : "اكتب السعر"}
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4" />
        </svg>
      </button>
    );
  const n = Number(v.replace(",", ".").replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))));
  const ok = Number.isFinite(n) && n > 0;
  return (
    <form
      className="bd-price-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ok) return;
        setV(null);
        if (n !== r.price) onSave(n);
      }}
    >
      <input autoFocus inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} onFocus={(e) => e.target.select()} onKeyDown={(e) => e.key === "Escape" && setV(null)} aria-label="السعر بالشيكل" />
      <button type="submit" disabled={!ok}>
        حفظ
      </button>
      <button type="button" onClick={() => setV(null)}>
        إلغاء
      </button>
    </form>
  );
}

/** Add, rename, reorder and remove the store's categories. */
function Categories({ cats, count, onSave }: { cats: Category[]; count: (id: string) => number; onSave: (next: Category[], done: string) => void }) {
  const [edit, setEdit] = useState<{ id: string; name: string; icon: IconName } | null>(null);
  const [ask, setAsk] = useState(false);
  const [show, setShow] = useState(false);
  const begin = (c: { id: string; name: string; icon: IconName }) => {
    setEdit(c);
    setAsk(false);
  };
  const commit = () => {
    if (!edit) return;
    const name = edit.name.trim().slice(0, 30);
    if (!name) return;
    if (edit.id) onSave(cats.map((c) => (c.id === edit.id ? { ...c, name, icon: edit.icon } : c)), "تم حفظ القسم");
    else onSave([...cats, { id: `c${Date.now().toString(36)}`, name, icon: edit.icon }], `أُضيف قسم «${name}». اختره للمنتجات من سهم كل منتج.`);
    setEdit(null);
  };
  const at = edit ? cats.findIndex((c) => c.id === edit.id) : -1;
  const shift = (d: -1 | 1) => {
    const next = [...cats];
    [next[at], next[at + d]] = [next[at + d], next[at]];
    onSave(next, "تم ترتيب الأقسام");
  };
  return (
    <section className="card bd-cats" aria-labelledby="bd-cats-t">
      <h2 id="bd-cats-t">
        <button type="button" aria-expanded={show} onClick={() => setShow((x) => !x)}>
          الأقسام
          <small>{cats.length ? cats.map((c) => c.name).join("، ") : "أضف أول قسم"}</small>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
      </h2>
      {show && (
      <div className="bd-cat-row">
        {cats.map((c) => (
          <button key={c.id} type="button" aria-pressed={edit?.id === c.id} onClick={() => (edit?.id === c.id ? setEdit(null) : begin(c))}>
            <CategoryIcon name={c.icon} size={19} />
            {c.name}
            <small>{count(c.id)}</small>
          </button>
        ))}
        {cats.length < MAX_CATEGORIES && (
          <button type="button" className="bd-cat-add" onClick={() => begin({ id: "", name: "", icon: "home" })}>
            <IcPlus /> قسم جديد
          </button>
        )}
      </div>
      )}
      {show && edit && (
        <form
          className="bd-cat-form"
          onSubmit={(e) => {
            e.preventDefault();
            commit();
          }}
        >
          <label>
            اسم القسم
            <input autoFocus={!edit.id} value={edit.name} maxLength={30} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="مثال: أدوات المطبخ" dir="auto" />
          </label>
          <div className="bd-icons" role="radiogroup" aria-label="أيقونة القسم">
            {CATEGORY_ICONS.map((ic) => (
              <button key={ic} type="button" role="radio" aria-checked={edit.icon === ic} aria-label={ICON_NAME[ic]} title={ICON_NAME[ic]} onClick={() => setEdit({ ...edit, icon: ic })}>
                <CategoryIcon name={ic} size={22} />
              </button>
            ))}
          </div>
          <div className="bd-cat-act">
            <button type="submit" className="a-btn a-btn-primary" disabled={!edit.name.trim()}>
              {edit.id ? "حفظ القسم" : "إضافة القسم"}
            </button>
            {edit.id && (
              <>
                <CopyOrder text={`/?cat=${edit.id}`} absolute label="انسخ رابط القسم" />
                <button type="button" className="a-btn" disabled={at <= 0} onClick={() => shift(-1)}>
                  قدّمه
                </button>
                <button type="button" className="a-btn" disabled={at >= cats.length - 1} onClick={() => shift(1)}>
                  أخّره
                </button>
                <button
                  type="button"
                  className={`a-btn a-btn-danger${ask ? " armed" : ""}`}
                  onClick={() => {
                    if (!ask) return setAsk(true);
                    onSave(cats.filter((c) => c.id !== edit.id), `حُذف قسم «${edit.name}»، والمنتجات بقيت`);
                    setEdit(null);
                  }}
                >
                  <IcTrash /> {ask ? "تأكيد الحذف" : "حذف القسم"}
                </button>
              </>
            )}
            <button type="button" className="a-btn" onClick={() => setEdit(null)}>
              إغلاق
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
