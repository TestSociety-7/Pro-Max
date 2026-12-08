"use client";

import { useEffect, useState, useTransition } from "react";
import { MAX_OFFERS, offerEndMs, type BundleContent, type Offer } from "@/lib/content";
import { updateBundle, updateOffers, type FormState } from "./actions";
import { IcCheck, IcGift, IcPlus, IcTrash } from "./icons";

type Status = "live" | "off" | "expired" | "draft";
type Filter = "all" | "live" | "off" | "expired";

const DAY = 86_400_000;

const blank = (): Offer => ({
  id: `o${Math.random().toString(36).slice(2, 8)}`,
  title: "",
  quantity: 2,
  price: 0,
  includesDelivery: true,
  badge: "",
  active: false,
  theme: "standard",
  endsAt: "",
});

function statusOf(x: { active: boolean; title: string; price: number; endsAt: string }, now: number): Status {
  if (x.endsAt && now >= offerEndMs(x.endsAt)) return "expired";
  if (!x.active) return "off";
  if (!x.title.trim() || x.price <= 0) return "draft";
  return "live";
}

const STATUS_LABEL: Record<Status, string> = { live: "فعّال الآن", off: "متوقف", expired: "منتهي", draft: "ناقص" };

function endText(endsAt: string, now: number): string {
  if (!endsAt) return "بدون تاريخ انتهاء";
  const [y, m, d] = endsAt.split("-");
  const end = offerEndMs(endsAt);
  if (now >= end) return `انتهى في ${d}/${m}/${y}`;
  const days = Math.ceil((end - now) / DAY);
  if (days <= 1) return "ينتهي اليوم";
  if (days === 2) return "ينتهي غداً";
  return `باقي ${days} ${days <= 10 ? "أيام" : "يوماً"} · حتى ${d}/${m}`;
}

const SALAD_IMG = "/product/cut-black-700.webp";
const SALAD_IMG_2 = "/product/cut-beige-700.webp";
const RACK_IMG = "/product/rack/cut-open-700.webp";

/** Product photos of an offer: the salad maker × quantity, or rack + salad for the bundle. */
function OfferMedia({ kind, quantity = 1, theme }: { kind: "offer" | "bundle"; quantity?: number; theme: "standard" | "blackfriday" }) {
  const imgs = kind === "bundle" ? [RACK_IMG, SALAD_IMG] : Array.from({ length: Math.min(quantity, 3) }, (_, i) => (i % 2 ? SALAD_IMG_2 : SALAD_IMG));
  return (
    <div className={`ob-media n${imgs.length}${theme === "blackfriday" ? " bf" : ""}${kind === "bundle" ? " duo" : ""}`} aria-hidden>
      <span className="ob-glow" />
      {imgs.map((src, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={i} src={src} alt="" loading="lazy" decoding="async" style={{ ["--i" as string]: i }} />
      ))}
      {kind === "offer" && quantity > 1 && <b className="ob-qty">×{quantity}</b>}
      {theme === "blackfriday" && <span className="ob-bf">BLACK FRIDAY</span>}
    </div>
  );
}

const pieces = (q: number) => (q === 1 ? "قطعة واحدة" : q === 2 ? "قطعتان" : `${q} قطع`);

type Editing = { kind: "offer"; draft: Offer; isNew: boolean } | { kind: "bundle"; draft: BundleContent } | null;

export function OffersBoard({
  initialOffers,
  initialBundle,
  unitPrice,
  serverNow,
}: {
  initialOffers: Offer[];
  initialBundle: BundleContent;
  unitPrice: number;
  serverNow: number;
}) {
  const [offers, setOffers] = useState<Offer[]>(initialOffers);
  const [bundle, setBundle] = useState<BundleContent>(initialBundle);
  const [editing, setEditing] = useState<Editing>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [armed, setArmed] = useState<string | null>(null);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, startBusy] = useTransition();
  const [now, setNow] = useState(serverNow);

  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(null), 3500);
    return () => clearTimeout(t);
  }, [armed]);

  const say = (r: FormState) => setToast({ ok: !!r.ok, text: r.message ?? (r.ok ? "تم الحفظ." : "تعذّر الحفظ.") });

  /** Save the whole offers list; returns true when the server accepted it. */
  const saveOffers = (next: Offer[], after?: () => void, okText?: string) =>
    startBusy(async () => {
      const fd = new FormData();
      fd.set("offers", JSON.stringify(next));
      const r = await updateOffers({}, fd);
      say(r.ok && okText ? { ok: true, message: okText } : r);
      if (r.ok) {
        setOffers(next);
        after?.();
      }
    });

  const saveBundle = (next: BundleContent, after?: () => void, okText?: string) =>
    startBusy(async () => {
      const fd = new FormData();
      if (next.active) fd.set("active", "on");
      if (next.includesDelivery) fd.set("includesDelivery", "on");
      fd.set("title", next.title);
      fd.set("price", next.price ? String(next.price) : "");
      fd.set("badge", next.badge);
      fd.set("endsAt", next.endsAt);
      const r = await updateBundle({}, fd);
      say(r.errors ? { ok: false, message: Object.values(r.errors)[0] ?? r.message } : r.ok && okText ? { ok: true, message: okText } : r);
      if (r.ok) {
        setBundle(next);
        after?.();
      }
    });

  const toggleOffer = (id: string) => {
    const o = offers.find((x) => x.id === id);
    if (!o) return;
    if (!o.active && (!o.title.trim() || o.price <= 0)) {
      setToast({ ok: false, text: "اكتب اسم العرض وسعره أولاً، ثم فعّله." });
      setEditing({ kind: "offer", draft: { ...o, active: true }, isNew: false });
      return;
    }
    saveOffers(
      offers.map((x) => (x.id === id ? { ...x, active: !x.active } : x)),
      undefined,
      o.active ? `تم إيقاف «${o.title}» ولن يظهر في المتجر.` : `تم تفعيل «${o.title}» وهو يظهر الآن في المتجر.`,
    );
  };
  const toggleBundle = () => {
    if (!bundle.active && (!bundle.title.trim() || bundle.price <= 0)) {
      setToast({ ok: false, text: "اكتب اسم الباقة وسعرها أولاً، ثم فعّلها." });
      setEditing({ kind: "bundle", draft: { ...bundle, active: true } });
      return;
    }
    saveBundle(
      { ...bundle, active: !bundle.active },
      undefined,
      bundle.active ? `تم إيقاف «${bundle.title}» ولن يظهر في المتجر.` : `تم تفعيل «${bundle.title}» وهو يظهر الآن في المتجر.`,
    );
  };
  const removeOffer = (id: string) => {
    if (armed !== id) return setArmed(id);
    setArmed(null);
    const gone = offers.find((x) => x.id === id);
    saveOffers(
      offers.filter((x) => x.id !== id),
      () => editing?.kind === "offer" && editing.draft.id === id && setEditing(null),
      `تم حذف «${gone?.title || "العرض"}».`,
    );
  };

  /* ---------- list rows (offers + the two-product bundle) ---------- */
  type Row =
    | { kind: "offer"; key: string; o: Offer; index: number; status: Status }
    | { kind: "bundle"; key: string; status: Status };
  const rows: Row[] = [
    { kind: "bundle", key: "bundle", status: statusOf(bundle, now) },
    ...offers.map((o, index) => ({ kind: "offer" as const, key: o.id, o, index, status: statusOf(o, now) })),
  ];
  const count = (s: Status) => rows.filter((r) => r.status === s).length;
  const liveRows = rows.filter((r) => r.status === "live");
  const shown = rows.filter((r) => filter === "all" || r.status === filter || (filter === "off" && r.status === "draft"));
  const newDraft = editing?.kind === "offer" && editing.isNew ? editing.draft : null;

  const titleOf = (r: Row) => (r.kind === "bundle" ? bundle.title || "باقة المنشر + ماكنة السلطة" : r.o.title || `عرض ${r.index + 1} (بدون اسم)`);
  const priceOf = (r: Row) => (r.kind === "bundle" ? bundle.price : r.o.price);
  const deliveryOf = (r: Row) => (r.kind === "bundle" ? bundle.includesDelivery : r.o.includesDelivery);
  const endsOf = (r: Row) => (r.kind === "bundle" ? bundle.endsAt : r.o.endsAt);

  return (
    <div className="ob">
      {/* ---------- summary ---------- */}
      <section className={`ob-hero${liveRows.length ? " has-live" : ""}`} aria-labelledby="ob-live-h">
        <div className="ob-hero-top">
          <span className="ob-hero-ic" aria-hidden>
            <IcGift />
          </span>
          <div>
            <p className="ob-hero-k" id="ob-live-h">
              {liveRows.length ? "العروض الظاهرة الآن في المتجر" : "لا يوجد عرض ظاهر في المتجر الآن"}
            </p>
            <p className="ob-hero-n">
              <b>{liveRows.length}</b> {liveRows.length === 1 ? "عرض فعّال" : "عروض فعّالة"}
              <span> من أصل {rows.length}</span>
            </p>
          </div>
        </div>
        {liveRows.length > 0 ? (
          <ul className="ob-live">
            {liveRows.map((r) => (
              <li key={r.key}>
                <span className="ob-live-img" aria-hidden>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={r.kind === "bundle" ? RACK_IMG : SALAD_IMG} alt="" />
                  <span className="ob-dot" />
                </span>
                <span className="ob-live-t">{titleOf(r)}</span>
                <span className="ob-live-p">{priceOf(r)} ₪</span>
                <span className="ob-live-e">{endText(endsOf(r), now)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="ob-hero-empty">الزبائن يرون السعر العادي فقط. فعّل عرضاً من القائمة بالأسفل ليظهر فوراً.</p>
        )}
        <div className="ob-stats">
          <span className="s-live">
            <b>{count("live")}</b> فعّال
          </span>
          <span className="s-off">
            <b>{count("off") + count("draft")}</b> متوقف
          </span>
          <span className="s-exp">
            <b>{count("expired")}</b> منتهي
          </span>
        </div>
      </section>

      {/* ---------- toolbar ---------- */}
      <div className="ob-bar">
        <div className="ob-filters" role="tablist" aria-label="تصفية العروض">
          {(
            [
              ["all", "الكل", rows.length],
              ["live", "فعّال", count("live")],
              ["off", "متوقف", count("off") + count("draft")],
              ["expired", "منتهي", count("expired")],
            ] as const
          ).map(([k, label, n]) => (
            <button key={k} type="button" role="tab" aria-selected={filter === k} className={filter === k ? "on" : ""} onClick={() => setFilter(k)}>
              {label} <i>{n}</i>
            </button>
          ))}
        </div>
        {offers.length < MAX_OFFERS && !newDraft && (
          <button
            type="button"
            className="a-btn a-btn-primary ob-add"
            disabled={busy}
            onClick={() => {
              setFilter("all");
              setEditing({ kind: "offer", draft: blank(), isNew: true });
            }}
          >
            <IcPlus /> عرض جديد
          </button>
        )}
      </div>

      {/* ---------- new offer ---------- */}
      {newDraft && (
        <article className="ob-card is-open is-new">
          <header className="ob-card-head">
            <span className="ob-tag">عرض جديد · ماكنة السلطة</span>
          </header>
          <OfferMedia kind="offer" quantity={newDraft.quantity} theme={newDraft.theme} />
          <OfferFields
            draft={newDraft}
            unitPrice={unitPrice}
            onChange={(d) => setEditing({ kind: "offer", draft: d, isNew: true })}
          />
          <EditActions
            busy={busy}
            label="إضافة العرض"
            onCancel={() => setEditing(null)}
            onSave={() => saveOffers([...offers, newDraft], () => setEditing(null), newDraft.active ? "تمت إضافة العرض وهو يظهر الآن في المتجر." : "تمت إضافة العرض (متوقف). فعّله متى أردت.")}
          />
        </article>
      )}

      {/* ---------- all offers ---------- */}
      <div className="ob-list">
        {shown.length === 0 && <p className="ob-none">لا توجد عروض في هذا القسم.</p>}
        {shown.map((r) => {
          const open =
            r.kind === "bundle" ? editing?.kind === "bundle" : editing?.kind === "offer" && !editing.isNew && editing.draft.id === r.o.id;
          const on = r.kind === "bundle" ? bundle.active : r.o.active;
          const theme = r.kind === "bundle" ? "blackfriday" : r.o.theme;
          const badge = r.kind === "bundle" ? bundle.badge : r.o.badge;
          return (
            <article key={r.key} className={`ob-card st-${r.status}${open ? " is-open" : ""}${theme === "blackfriday" && r.kind === "offer" ? " bf" : ""}`}>
              <header className="ob-card-head">
                <span className={`ob-status st-${r.status}`}>
                  <span className="ob-dot" aria-hidden />
                  {STATUS_LABEL[r.status]}
                </span>
                <span className="ob-tag">{r.kind === "bundle" ? "باقة: المنشر + ماكنة السلطة" : `ماكنة السلطة · ${pieces(r.o.quantity)}`}</span>
                <label className="switch ob-switch" title={on ? "إيقاف العرض" : "تفعيل العرض"}>
                  <input
                    type="checkbox"
                    checked={on}
                    disabled={busy}
                    onChange={() => (r.kind === "bundle" ? toggleBundle() : toggleOffer(r.o.id))}
                    aria-label={`${on ? "إيقاف" : "تفعيل"} ${titleOf(r)}`}
                  />
                  <span aria-hidden />
                </label>
              </header>

              <OfferMedia kind={r.kind} quantity={r.kind === "offer" ? r.o.quantity : 2} theme={theme} />
              <div className="ob-card-body">
                <h3>
                  {titleOf(r)}
                  {badge && <em className="ob-badge">{badge}</em>}
                </h3>
                <div className="ob-meta">
                  <span className="ob-price">
                    {priceOf(r) > 0 ? `${priceOf(r)} ₪` : "بدون سعر"}
                    <small>{deliveryOf(r) ? "شامل التوصيل" : "+ التوصيل"}</small>
                  </span>
                  <span className={`ob-end${r.status === "expired" ? " is-exp" : ""}`}>{endText(endsOf(r), now)}</span>
                </div>
              </div>

              {!open && (
                <div className="ob-card-acts">
                  <button
                    type="button"
                    className="a-btn"
                    disabled={busy}
                    onClick={() =>
                      setEditing(r.kind === "bundle" ? { kind: "bundle", draft: { ...bundle } } : { kind: "offer", draft: { ...r.o }, isNew: false })
                    }
                  >
                    تعديل
                  </button>
                  {r.kind === "offer" && (
                    <button type="button" className={`a-btn a-btn-danger${armed === r.o.id ? " armed" : ""}`} disabled={busy} onClick={() => removeOffer(r.o.id)}>
                      <IcTrash /> {armed === r.o.id ? "اضغط مرة أخرى للحذف" : "حذف"}
                    </button>
                  )}
                </div>
              )}

              {open && editing?.kind === "offer" && (
                <>
                  <OfferFields draft={editing.draft} unitPrice={unitPrice} onChange={(d) => setEditing({ kind: "offer", draft: d, isNew: false })} />
                  <EditActions
                    busy={busy}
                    label="حفظ التعديلات"
                    onCancel={() => setEditing(null)}
                    onSave={() => {
                      const d = editing.draft;
                      saveOffers(
                        offers.map((x) => (x.id === d.id ? d : x)),
                        () => setEditing(null),
                        "تم حفظ التعديلات.",
                      );
                    }}
                  />
                </>
              )}
              {open && editing?.kind === "bundle" && (
                <>
                  <BundleFields draft={editing.draft} onChange={(d) => setEditing({ kind: "bundle", draft: d })} />
                  <EditActions busy={busy} label="حفظ التعديلات" onCancel={() => setEditing(null)} onSave={() => saveBundle(editing.draft, () => setEditing(null), "تم حفظ التعديلات.")} />
                </>
              )}
            </article>
          );
        })}
      </div>

      {toast && (
        <p className={`ob-toast${toast.ok ? " ok" : " err"}`} role={toast.ok ? "status" : "alert"}>
          {toast.ok && <IcCheck />} {toast.text}
        </p>
      )}
    </div>
  );
}

function EditActions({ busy, label, onSave, onCancel }: { busy: boolean; label: string; onSave: () => void; onCancel: () => void }) {
  return (
    <div className="ob-edit-acts">
      <button type="button" className="a-btn a-btn-primary" disabled={busy} aria-busy={busy} onClick={onSave}>
        {busy ? <span className="spinner" aria-hidden /> : null}
        {busy ? "جارٍ الحفظ…" : label}
      </button>
      <button type="button" className="a-btn" disabled={busy} onClick={onCancel}>
        إلغاء
      </button>
    </div>
  );
}

function OfferFields({ draft: o, unitPrice, onChange }: { draft: Offer; unitPrice: number; onChange: (o: Offer) => void }) {
  const set = (p: Partial<Offer>) => onChange({ ...o, ...p });
  const normal = unitPrice * o.quantity;
  const saving = normal > 0 && o.price > 0 ? normal - o.price : 0;
  return (
    <div className="ob-form admin-form">
      <div className="grid-2">
        <label className="a-field">
          <span className="a-label">اسم العرض</span>
          <input value={o.title} onChange={(e) => set({ title: e.target.value })} placeholder="مثال: عرض القطعتين" dir="auto" maxLength={60} />
        </label>
        <label className="a-field">
          <span className="a-label">شارة صغيرة (اختياري)</span>
          <input value={o.badge} onChange={(e) => set({ badge: e.target.value })} placeholder="مثال: الأكثر طلباً" dir="auto" maxLength={30} />
        </label>
      </div>
      <div className="grid-2">
        <label className="a-field">
          <span className="a-label">عدد القطع</span>
          <input inputMode="numeric" value={o.quantity} onChange={(e) => set({ quantity: Math.min(10, Math.max(1, parseInt(e.target.value.replace(/\D/g, ""), 10) || 1)) })} />
        </label>
        <label className="a-field">
          <span className="a-label">سعر العرض كاملاً (₪)</span>
          <input inputMode="decimal" value={o.price || ""} placeholder="270" onChange={(e) => set({ price: Number(e.target.value.replace(/[^\d.]/g, "")) || 0 })} />
        </label>
      </div>
      <div className="grid-2">
        <div className="a-field">
          <span className="a-label">تصميم العرض</span>
          <div className="theme-pick">
            <label className={o.theme === "standard" ? "on" : ""}>
              <input type="radio" name={`theme-${o.id}`} checked={o.theme === "standard"} onChange={() => set({ theme: "standard" })} />
              عادي
            </label>
            <label className={`bf${o.theme === "blackfriday" ? " on" : ""}`}>
              <input type="radio" name={`theme-${o.id}`} checked={o.theme === "blackfriday"} onChange={() => set({ theme: "blackfriday" })} />
              BLACK FRIDAY
            </label>
          </div>
        </div>
        <label className="a-field">
          <span className="a-label">ينتهي في (اختياري)</span>
          <input type="date" value={o.endsAt} onChange={(e) => set({ endsAt: e.target.value })} dir="ltr" />
          <span className="a-hint">يظهر عدّاد تنازلي، ويختفي العرض تلقائياً بعد هذا اليوم.</span>
        </label>
      </div>
      <div className="ob-toggles">
        <label className="switch">
          <input type="checkbox" checked={o.includesDelivery} onChange={(e) => set({ includesDelivery: e.target.checked })} />
          <span aria-hidden />
          السعر شامل التوصيل
        </label>
        <label className="switch">
          <input type="checkbox" checked={o.active} onChange={(e) => set({ active: e.target.checked })} />
          <span aria-hidden />
          إظهار العرض في المتجر
        </label>
      </div>
      {saving > 0 && (
        <p className="offer-saving">
          يوفّر الزبون {saving} ₪ مقارنة بشراء {o.quantity === 1 ? "قطعة واحدة" : `${o.quantity} قطع`} بالسعر العادي{o.includesDelivery ? "، والتوصيل مجاني" : ""}.
        </p>
      )}
    </div>
  );
}

function BundleFields({ draft: b, onChange }: { draft: BundleContent; onChange: (b: BundleContent) => void }) {
  const set = (p: Partial<BundleContent>) => onChange({ ...b, ...p });
  return (
    <div className="ob-form admin-form">
      <div className="grid-2">
        <label className="a-field">
          <span className="a-label">اسم العرض</span>
          <input value={b.title} onChange={(e) => set({ title: e.target.value })} dir="auto" maxLength={80} />
        </label>
        <label className="a-field">
          <span className="a-label">السعر للقطعتين معاً (₪)</span>
          <input inputMode="decimal" value={b.price || ""} placeholder="0" onChange={(e) => set({ price: Number(e.target.value.replace(/[^\d.]/g, "")) || 0 })} />
        </label>
      </div>
      <div className="grid-2">
        <label className="a-field">
          <span className="a-label">الشارة</span>
          <input value={b.badge} onChange={(e) => set({ badge: e.target.value })} dir="auto" maxLength={30} />
          <span className="a-hint">مثال: Black Friday. اتركه فارغاً لإخفائها.</span>
        </label>
        <label className="a-field">
          <span className="a-label">ينتهي في (اختياري)</span>
          <input type="date" value={b.endsAt} onChange={(e) => set({ endsAt: e.target.value })} dir="ltr" />
          <span className="a-hint">اتركه فارغاً ليبقى العرض بدون عدّاد.</span>
        </label>
      </div>
      <div className="ob-toggles">
        <label className="switch">
          <input type="checkbox" checked={b.includesDelivery} onChange={(e) => set({ includesDelivery: e.target.checked })} />
          <span aria-hidden />
          السعر شامل التوصيل
        </label>
        <label className="switch">
          <input type="checkbox" checked={b.active} onChange={(e) => set({ active: e.target.checked })} />
          <span aria-hidden />
          إظهار العرض في المتجر
        </label>
      </div>
    </div>
  );
}
