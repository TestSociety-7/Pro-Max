"use client";

import { copyText } from "@/lib/copy";
import { t, pieces } from "./lang";
import { flushSync } from "react-dom";
import { startTransition, useActionState, useEffect, useMemo, useRef, useState } from "react";
import { rememberCustomer, rememberOrder, savedCustomer, type Customer } from "./customer";
import { InstallCard, NotifyConsent } from "./CustomerApp";
import { placeOrder, type OrderState } from "./actions";
import { useSelectedColor } from "./client";
import { TownField } from "./TownField";
import { validateOrder, type FieldErrors, type OrderInput } from "@/lib/validation";
import { CheckIcon, WhatsAppIcon } from "./icons";
import { Celebration } from "./showcase";
import { money, OFFER_EVENT, type OfferView } from "./offers";
import { ITEM_EVENT } from "./open";
import { cartTotals } from "@/lib/cart";
import { useCartLines, type CartInfo } from "./cartui";
import { cartEntries, clearCart, openCart } from "./cart";

const NO_CART: CartInfo = { products: {}, currency: "ILS", insideCents: 0, zoneFeeCents: 0, freeFromCents: 0 };

type Props = {
  /** Generated on the server per page view; retries of the same submit reuse it. */
  idempotencyKey: string;
  open: boolean;
  unitCents: number;
  currency: string;
  zones: { key: string; label: string; feeCents: number }[];
  freeDeliveryFromCents: number;
  maxPerOrder: number;
  colors: { key: string; label: string; available: boolean }[];
  supportPhone: string;
  deliveryEstimate: string;
  offers: OfferView[];
  /** every shown product, in the admin's order: "salad", "rack" or an added product's id */
  pickOrder: string[];
  /** the salad maker is shown on the site */
  saladShown: boolean;
  /** the salad maker can be ordered */
  saladOpen: boolean;
  /** the drying rack, when it can be ordered */
  rack: { name: string; priceCents: number; extraCents: number; maxPerOrder: number; orderable: boolean; includesDelivery: boolean; was?: string } | null;
  /** the salad maker's old price, struck through ("" = none) */
  saladWas?: string;
  /** after saving, the customer is sent to WhatsApp with the order message */
  whatsappCheckout: boolean;
  /** Web Push key, for the customer's yes / no notification question after ordering */
  vapidKey?: string;
  /** rack + salad maker together at one price, when it is on */
  bundle: { title: string; badge: string; /** the holiday picture, null = the two product photos */ scene: string | null; priceCents: number; wasCents: number; includesDelivery: boolean } | null;
  /** products added from the admin */
  extras?: { id: string; name: string; img: string; cut?: boolean; priceCents: number; extraCents: number; maxPerOrder: number; orderable: boolean; includesDelivery: boolean; was?: string }[];
  /** «سلتي»: prices of every product, to order the whole cart at once */
  cart?: CartInfo;
};

/** Lets the admin see that WhatsApp opened with this order's message. */
function markWaOpened(ref: string, key: string) {
  try {
    const body = new Blob([JSON.stringify({ ref, key })], { type: "application/json" });
    if (!navigator.sendBeacon?.("/api/wa-opened", body)) fetch("/api/wa-opened", { method: "POST", body, keepalive: true }).catch(() => {});
  } catch {}
}

/** The order's short tracking link, to keep or share (no WhatsApp needed). */
export function ShortLink({ code }: { code: string }) {
  const [url, setUrl] = useState(`/t/${code}`);
  const [done, setDone] = useState(false);
  const [canShare, setCanShare] = useState(false);
  useEffect(() => {
    setUrl(`${window.location.origin}/t/${code}`);
    setCanShare(typeof navigator.share === "function");
  }, [code]);
  const copy = async () => {
    if (!(await copyText(url))) return void window.prompt(t("انسخ الرابط"), url);
    setDone(true);
    setTimeout(() => setDone(false), 1800);
  };
  const share = async () => {
    try {
      await navigator.share({ title: t("رابط تتبّع طلبي"), url });
    } catch {
      /* closed */
    }
  };
  return (
    <div className="short-link">
      <span className="short-label">{t("رابط تتبّع طلبك")}</span>
      <a href={url} dir="ltr" className="short-url">
        {url.replace(/^https?:\/\//, "")}
      </a>
      <div className="short-actions">
        <button type="button" className="btn btn-ghost btn-small" onClick={copy}>
          {done ? t("تم النسخ ✓") : t("نسخ")}
        </button>
        {canShare && (
          <button type="button" className="btn btn-ghost btn-small" onClick={share}>
            {t("مشاركة")}
          </button>
        )}
      </div>
    </div>
  );
}

const FIELD_NAME: Partial<Record<keyof OrderInput, string>> = { color: "اللون", quantity: "الكمية", zone: "منطقة التوصيل", name: "الاسم", phone: "الهاتف", area: "المدينة / البلدة", address: "العنوان" };
const FIELD_ORDER: (keyof OrderInput)[] = ["color", "quantity", "name", "phone", "area", "zone", "address", "note"];

export function OrderForm(p: Props) {
  const [state, action, pending] = useActionState<OrderState, FormData>(placeOrder, { status: "idle" });
  const available = p.colors.filter((c) => c.available);
  const [color, setColor] = useSelectedColor(available[0]?.key ?? "");
  const [qty, setQty] = useState(1);
  // with a single delivery area there is nothing to choose
  const [zone, setZone] = useState(p.zones.length === 1 ? p.zones[0].key : "");
  // when an offer is active it is the only choice, picked for the customer
  const [offerId, setOfferId] = useState(p.offers[0]?.id ?? "");
  const [unitColors, setUnitColors] = useState<string[]>([]);
  const extras = p.extras ?? [];
  // the first product that can be ordered, in the admin's order
  const firstOpen =
    p.pickOrder.map((k) => (k === "rack" ? (p.rack?.orderable ? "rack" : "") : k === "salad" ? (p.saladOpen ? "salad" : "") : extras.some((x) => x.id === k && x.orderable) ? `x:${k}` : "")).find(Boolean) ??
    (p.saladOpen ? "salad" : "rack");
  const order = p.pickOrder.filter((k) => (k === "salad" ? p.saladShown : k === "rack" ? !!p.rack : extras.some((x) => x.id === k)));
  const [item, setItem] = useState<string>(
    firstOpen,
  );
  const extra = item.startsWith("x:") ? extras.find((x) => x.id === item.slice(2) && x.orderable) : undefined;
  const isRack = item === "rack" && !!p.rack?.orderable;
  const isBundle = item === "bundle" && !!p.bundle;
  const cartData = useCartLines(p.cart ?? NO_CART);
  const isCart = item === "cart" && cartData.lines.length > 0;
  // a product added from the admin works like the rack: one model, no colors, no offers
  const single = isRack || !!extra || isCart;
  const offer = single || isBundle ? undefined : p.offers.find((o) => o.id === offerId);
  const maxQty = isBundle || isCart ? 1 : extra ? extra.maxPerOrder : isRack ? p.rack!.maxPerOrder : p.maxPerOrder;
  const pickItem = (next: string) => {
    if (next === "bundle" && !p.bundle) return;
    if (next === "cart" && !cartEntries().length) return;
    if (next === "rack" && !p.rack?.orderable) return;
    if (next === "salad" && !p.saladOpen) return;
    if (next.startsWith("x:") && !extras.some((x) => x.id === next.slice(2) && x.orderable)) return;
    setItem(next);
    setQty(1);
    setSeen([]);
  };
  const packRef = useRef<HTMLFieldSetElement>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  // "Order this offer" buttons on the page pick it here
  useEffect(() => {
    const on = (e: Event) => {
      const id = String((e as CustomEvent).detail ?? "");
      if (!p.offers.some((o) => o.id === id)) return;
      pickItem("salad");
      setOfferId(id);
      packRef.current?.classList.remove("flash-pick");
      void packRef.current?.offsetWidth;
      packRef.current?.classList.add("flash-pick");
    };
    const onItem = (e: Event) => {
      const v = String((e as CustomEvent).detail ?? "");
      if (v === "salad" || v === "rack" || v === "bundle" || v === "cart") pickItem(v);
      else if (extras.some((x) => x.id === v)) pickItem(`x:${v}`);
    };
    window.addEventListener(OFFER_EVENT, on);
    window.addEventListener(ITEM_EVENT, onItem);
    return () => {
      window.removeEventListener(OFFER_EVENT, on);
      window.removeEventListener(ITEM_EVENT, onItem);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.offers, p.rack, p.saladOpen, p.bundle, p.extras]);
  useEffect(() => {
    if (item === "cart" && !cartData.lines.length && state.status !== "success") setItem(firstOpen);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item, cartData.lines.length]);
  const key = p.idempotencyKey;
  const [remind, setRemind] = useState(false);
  // the confirm button turns into a truck that drives off before the success screen
  const [drive, setDrive] = useState<0 | 1 | 2>(0);
  const shown = state.status === "success" && drive !== 1;
  // what is wrong now, and the fields the customer has already left: only those show it
  const [wrong, setWrong] = useState<FieldErrors | null>(null);
  const [seen, setSeen] = useState<(keyof OrderInput)[]>([]);
  const formRef = useRef<HTMLFormElement>(null);
  // returning customer: the delivery details of the last order on this phone are filled in, and
  // shown as one short card instead of the fields (they stay in the form, «تعديل» opens them)
  const [known, setKnown] = useState<Customer | null>(null);
  const sent = useRef<Customer | null>(null);
  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    const c = savedCustomer();
    for (const k of ["name", "phone", "area", "address"] as const) {
      const el = form.querySelector<HTMLInputElement>(`input[name="${k}"]`);
      if (el && c[k] && !el.value) el.value = c[k];
    }
    const area = p.zones.length === 1 || p.zones.some((z) => z.key === c.zone);
    if (area && p.zones.length > 1) setZone(c.zone);
    if (area && c.name && c.phone && c.area && c.address) setKnown(c);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const successRef = useRef<HTMLDivElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);

  const serverErrors = state.status === "error" ? state.fieldErrors ?? {} : {};
  const errors: FieldErrors = { ...serverErrors };
  for (const f of seen) {
    if (wrong?.[f]) errors[f] = wrong[f];
    else delete errors[f];
  }
  const left = wrong && FIELD_ORDER.filter((f) => wrong[f]);

  useEffect(() => {
    if (shown && state.status === "success" && state.whatsappUrl) {
      // Hand the order to WhatsApp so the store gets it as a message too.
      // WhatsApp first: hand the order message over straight away
      // first a short reminder that the order only counts once the message is sent
      setRemind(true);
      const t = setTimeout(() => {
        // mark "WhatsApp opened" only when WhatsApp is really opened, not when the order is saved
        if (state.ref) markWaOpened(state.ref, p.idempotencyKey);
        window.location.assign(state.whatsappUrl);
      }, 3000);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, shown]);

  useEffect(() => {
    // remember the order and the name on this phone («طلباتي» and the welcome back), no account needed
    if (state.status === "success" && item === "cart") clearCart();
    if (state.status === "success" && state.track) {
      rememberOrder({ ref: state.ref, t: state.track });
      rememberCustomer(sent.current ?? { name: state.name });
    }
  }, [state]);

  useEffect(() => {
    if (shown) successRef.current?.focus();
    if (state.status === "error") {
      setDrive(0);
      const first = FIELD_ORDER.find((f) => state.fieldErrors?.[f]);
      if (first) goTo(first);
      else errorRef.current?.focus();
      setSeen([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, shown]);

  const subtotal = extra ? extra.priceCents + extra.extraCents * (qty - 1) : isBundle ? p.bundle!.priceCents : isRack ? p.rack!.priceCents + p.rack!.extraCents * (qty - 1) : offer ? offer.priceCents : p.unitCents * qty;
  const zoneFeeCents = p.zones.find((z) => z.key === zone)?.feeCents ?? 0;
  // offer or rack whose price already covers delivery everywhere
  const deliveryIncluded = extra ? extra.includesDelivery : isBundle ? p.bundle!.includesDelivery : isRack ? p.rack!.includesDelivery : !!offer?.includesDelivery;
  const fee =
    !zone || deliveryIncluded
      ? 0
      : p.freeDeliveryFromCents > 0 && subtotal >= p.freeDeliveryFromCents
        ? 0
        : zoneFeeCents;
  let total = subtotal + fee;
  // «سلتي»: one delivery for the whole cart
  const ct = cartTotals(
    cartData.lines.map((l) => ({ qty: l.e.q, priceCents: l.p.priceCents, incl: l.p.incl, inclAll: l.p.inclAll })),
    p.cart?.insideCents ?? 0,
    zoneFeeCents,
    p.freeDeliveryFromCents,
  );
  // prices that already include delivery: show the full price even before the zone is picked
  const cartFee = zone || ct.deliveryInPrice ? ct.deliveryCents : 0;
  if (isCart) total = ct.goodsCents + cartFee;

  const one = extra ? extra.id : isRack ? "rack" : !offer && !isBundle ? "salad" : "";
  const deal = isBundle ? p.bundle! : offer;
  const oneInfo = p.cart?.products[one];
  const offCents = isCart ? cartData.offCents : deal ? (deal.wasCents ? deal.wasCents - deal.priceCents : 0) : oneInfo?.wasCents ? (oneInfo.wasCents - oneInfo.priceCents) * qty : 0;

  const values = state.status === "error" ? state.values ?? {} : {};

  function readForm(form: HTMLFormElement): OrderInput {
    const fd = new FormData(form);
    const s = (k: string) => (typeof fd.get(k) === "string" ? String(fd.get(k)) : "");
    return {
      name: s("name"),
      phone: s("phone"),
      address: s("address"),
      area: s("area"),
      note: s("note"),
      color: s("color"),
      quantity: Number(s("quantity")),
      zone: s("zone"),
    };
  }

  const opts = useMemo(
    () => ({ maxPerOrder: offer ? offer.quantity : maxQty, colors: isRack ? ["rack"] : extra || isCart ? ["one"] : available.map((c) => c.key) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [maxQty, p.colors, offer, isRack, extra, isCart],
  );

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    // Submit manually so the customer's typing is never reset by React after a
    // server-side error. Without JS the native form post still reaches the action.
    e.preventDefault();
    if (pending) return;
    const errs = validateOrder(readForm(e.currentTarget), opts);
    if (!Object.keys(errs).length) {
      const v = readForm(e.currentTarget);
      sent.current = { name: v.name, phone: v.phone, area: v.area, address: v.address, zone: v.zone };
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
        setDrive(1);
        setTimeout(() => setDrive(2), 1500);
      }
      const fd = new FormData(e.currentTarget);
      startTransition(() => action(fd));
      return;
    }
    setWrong(errs);
    setSeen(FIELD_ORDER);
    const first = FIELD_ORDER.find((f) => errs[f]);
    if (first) goTo(first);
  }

  /** Opens the delivery fields when they are folded, then puts the cursor in one of them. */
  function goTo(f: keyof OrderInput) {
    flushSync(() => setKnown(null));
    formRef.current?.querySelector<HTMLElement>(`[name="${f}"]`)?.focus();
  }

  // what is still missing, said above the button while the customer types
  function check() {
    if (!formRef.current) return;
    const e = validateOrder(readForm(formRef.current), opts);
    setWrong((was) => (was && JSON.stringify(was) === JSON.stringify(e) ? was : e));
  }
  useEffect(check, [zone, item, color, known, opts]); // eslint-disable-line react-hooks/exhaustive-deps

  /** A field that was filled in and left says at once if something is wrong with it. */
  function leave(e: React.FocusEvent<HTMLInputElement>) {
    const f = e.target.name as keyof OrderInput;
    if (e.target.value.trim()) setSeen((s) => (s.includes(f) ? s : [...s, f]));
  }

  const pickExtra = (x: (typeof extras)[number], wide: boolean) => (
    // an odd product left at the end of the grid takes the whole row
    <label key={x.id} className={`item-option${wide ? " item-wide" : ""}`}>
      <input type="radio" name="item_pick" value={`x:${x.id}`} checked={extra?.id === x.id} disabled={!x.orderable} onChange={() => pickItem(`x:${x.id}`)} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={x.img} alt="" width={64} height={64} className={x.cut ? undefined : "item-photo"} />
      <span>{x.name}</span>
      <small className="item-price">
        {x.orderable && x.was ? <s className="item-was">{x.was}</s> : null}
        {x.orderable ? `${money(x.priceCents, p.currency)}${x.includesDelivery ? t(" مع التوصيل") : ""}` : t("غير متاح حالياً")}
      </small>
    </label>
  );

  if (shown) {
    return (
      <div className="order-success" ref={successRef} tabIndex={-1} role="status" aria-live="polite">
        {remind && state.whatsappUrl && (
          <div className="wa-remind-pop" role="alertdialog" aria-labelledby="wa-remind-title">
            <div className="wa-remind-card">
              <span className="wa-remind-icon" aria-hidden>
                <WhatsAppIcon />
              </span>
              <h3 id="wa-remind-title">{t("تذكير مهم")}</h3>
              <p>{t("حُفظ طلبك في المتجر. سيفتح واتساب الآن، اضغط «إرسال» هناك لتأكيد طلبك.")}</p>
              <span className="wa-remind-bar" aria-hidden />
              <a className="btn btn-whatsapp btn-block" href={state.whatsappUrl} onClick={() => {
                  if (state.ref) markWaOpened(state.ref, p.idempotencyKey);
                  setRemind(false);
                }}>
                <WhatsAppIcon />{" "}{t("افتح واتساب الآن")}
              </a>
            </div>
          </div>
        )}
        <Celebration run />
        <div className="success-3d" aria-hidden>
          <span className="success-ring" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={extra ? extra.img : isRack ? p.cart?.products.rack?.img : color === "beige" ? "/product/beige-480.webp" : p.cart?.products.salad?.img} alt="" width={260} height={260} className="success-photo" />
          <span className="success-badge">
            <CheckIcon />
          </span>
        </div>
        <h3>{state.ref ? t("تم استلام طلبك، شكراً {0}!", state.name) : t("شكراً {0}! خطوة أخيرة", state.name)}</h3>
        {state.whatsappUrl && (
          <ol className="wa-steps">
            {state.ref ? (
              <>
                <li className="done">
                  <span aria-hidden>✓</span>{" "}{t("تم حفظ الطلب")}
                </li>
                <li className="now">
                  <span aria-hidden>2</span>{" "}{t("أرسل رسالة الطلب على واتساب لتأكيده")}
                </li>
              </>
            ) : (
              // WhatsApp-only checkout: the order counts once the message is sent
              <li className="now">
                <span aria-hidden>!</span>{" "}{t("أرسل رسالة الطلب على واتساب لإتمام طلبك")}
              </li>
            )}
          </ol>
        )}
        {state.whatsappUrl && (
          <a className="btn btn-whatsapp btn-block wa-primary" href={state.whatsappUrl} onClick={() => state.ref && markWaOpened(state.ref, p.idempotencyKey)}>
            <WhatsAppIcon />{" "}{t("إرسال الطلب على واتساب")}
          </a>
        )}
        {state.ref && (
        <p className="success-ref">
          {t("رقم الطلب:")}{" "}<strong dir="ltr">{state.ref}</strong>
        </p>
        )}
        <dl className="success-summary">
          {!single && state.color !== "—" && (
            <div>
              <dt>{t("اللون")}</dt>
              <dd>{state.color}</dd>
            </div>
          )}
          <div>
            <dt>{t("الكمية")}</dt>
            <dd>{state.quantity}</dd>
          </div>
          <div>
            <dt>{t("المبلغ عند الاستلام")}</dt>
            <dd>{state.total}</dd>
          </div>
        </dl>
        <p>
          {t("سنتصل بك على الرقم")}{" "}<bdi dir="ltr">{state.phone}</bdi>{" "}{t("لتأكيد الطلب والعنوان")}
          {p.deliveryEstimate ? t("، والتوصيل المتوقع: {0}.", p.deliveryEstimate) : "."}{" "}{t("ستدفع نقداً عند الاستلام.")}
        </p>
        {state.track && (
          <>
            {state.short && <ShortLink code={state.short} />}
            <a className="btn btn-primary btn-block track-cta" href={`/track/${state.track}`}>
              {t("تتبّع طلبك وفعّل الإشعارات")}
            </a>
          </>
        )}
        {state.ref && <p className="muted">{t("احتفظ برقم الطلب في حال احتجت للتواصل معنا.")}</p>}
        {state.track && <InstallCard compact />}
        {state.track && p.vapidKey && <NotifyConsent vapidKey={p.vapidKey} delay={2200} token={state.track} />}
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            window.location.hash = "order";
            window.location.reload();
          }}
        >
          {t("طلب جديد")}
        </button>
      </div>
    );
  }

  if (!p.open) {
    return (
      <div className="order-closed" role="status">
        <h3>{t("الطلب عبر الموقع غير متاح حالياً")}</h3>
        <p>
          {p.supportPhone ? (
            <>
              {t("للطلب أو الاستفسار اتصل بنا على")}{" "}<a href={`tel:${p.supportPhone}`} dir="ltr">{p.supportPhone}</a>.
            </>
          ) : (
            t("سيُفتح الطلب قريباً.")
          )}
        </p>
      </div>
    );
  }

  const err = (k: keyof OrderInput) =>
    errors[k] ? (
      <p className="field-error" id={`err-${k}`}>
        {t(errors[k]!)}
      </p>
    ) : null;
  const a11y = (k: keyof OrderInput) => ({
    "aria-invalid": errors[k] ? true : undefined,
    "aria-describedby": errors[k] ? `err-${k}` : undefined,
  });

  const hasPicker = !!p.rack || extras.length > 0;
  // part of the product's card: what is ordered and how many, together
  const quantity = offer || isBundle || isCart ? (
    <input type="hidden" name="quantity" value={offer ? offer.quantity : 1} />
  ) : (
    <div className="qty-row">
      <label htmlFor="quantity">{t("الكمية")}</label>
      <div className="qty">
        <button type="button" aria-label={t("إنقاص الكمية")} onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1}>
          −
        </button>
        <input
          id="quantity"
          name="quantity"
          inputMode="numeric"
          value={qty}
          onChange={(e) => {
            const n = parseInt(e.target.value.replace(/\D/g, ""), 10);
            setQty(Number.isFinite(n) ? Math.min(Math.max(n, 1), maxQty) : 1);
          }}
          {...a11y("quantity")}
        />
        <button
          type="button"
          aria-label={t("زيادة الكمية")}
          onClick={() => setQty((q) => Math.min(maxQty, q + 1))}
          disabled={qty >= maxQty}
        >
          +
        </button>
      </div>
      {err("quantity")}
    </div>
  );

  return (
    <form ref={formRef} action={action} onSubmit={onSubmit} onInput={check} noValidate className="order-form" aria-describedby="cod-note">
      <input type="hidden" name="idempotencyKey" value={key} />
      <div className="hp" aria-hidden>
        <label>
          {t("اترك هذا الحقل فارغاً")}
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      {isCart && (
        <div className="field cart-in-form">
          <div className="cif-head">
            <strong>{`${t("سلتي")} · ${pieces(ct.units)}`}</strong>
            <button type="button" className="cif-edit" onClick={openCart}>
              {t("تعديل السلة")}
            </button>
          </div>
          <ul className="cif-lines">
            {cartData.lines.map(({ e, p: cp }) => (
              <li key={`${e.k}:${e.c}`}>
                <span className={`cif-pic${cp.cut ? "" : " is-photo"}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={e.k === "salad" && e.c === "beige" ? "/product/beige-480.webp" : cp.img} alt="" />
                </span>
                <span className="cif-name">
                  {cp.name}
                  {e.c && cp.colors.length > 1 && <small> · {cp.colors.find((c) => c.key === e.c)?.label}</small>}
                </span>
                <span className="cif-q">× {e.q}</span>
              </li>
            ))}
          </ul>
          <button type="button" className="cif-single" onClick={() => pickItem(firstOpen)}>
            {t("أو اطلب منتجاً واحداً فقط")}
          </button>
          <input type="hidden" name="cart" value={JSON.stringify(cartData.lines.map(({ e }) => ({ k: e.k, c: e.c, q: e.q })))} />
        </div>
      )}
      {!isCart && hasPicker && (
        <fieldset className="field">
          <legend>{pickerOpen ? t("اختر المنتج") : t("المنتج")}</legend>
          {!pickerOpen && (
            <button type="button" className="item-change" onClick={() => setPickerOpen(true)}>
              {t("تغيير المنتج")}
            </button>
          )}
          {/* the chosen product only; «تغيير» shows them all (person 2026-12-17: easier checkout) */}
          <div className={`item-options${p.bundle ? " n3" : ""}${pickerOpen ? "" : " is-collapsed"}`} onChange={() => setPickerOpen(false)}>
            {order.map((k, i) => {
              const wide = i === order.length - 1 && order.length % 2 === 1;
              if (k === "salad")
                return (
                  <label key={k} className={`item-option${wide ? " item-wide" : ""}`}>
                    <input type="radio" name="item_pick" value="salad" checked={!single && !isBundle} disabled={!p.saladOpen} onChange={() => pickItem("salad")} />
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.cart?.products.salad?.img} alt="" width={64} height={64} className="item-photo" />
                    <span>{p.cart?.products.salad?.name}</span>
                    <small className="item-price">
                      {p.saladWas ? <s className="item-was">{p.saladWas}</s> : null}
                      {p.offers[0] ? money(p.offers[0].priceCents, p.currency) : money(p.unitCents, p.currency)}
                    </small>
                  </label>
                );
              if (k === "rack" && p.rack)
                return (
                  <label key={k} className={`item-option${wide ? " item-wide" : ""}`}>
                    <input type="radio" name="item_pick" value="rack" checked={isRack} disabled={!p.rack.orderable} onChange={() => pickItem("rack")} />
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.cart?.products.rack?.img} alt="" width={64} height={64} className="item-photo" />
                    <span>{p.rack.name}</span>
                    <small className="item-price">
                      {p.rack.orderable && p.rack.was ? <s className="item-was">{p.rack.was}</s> : null}
                      {p.rack.orderable ? `${money(p.rack.priceCents, p.currency)}${p.rack.includesDelivery ? t(" مع التوصيل") : ""}` : t("السعر يُعلن قريباً")}
                    </small>
                  </label>
                );
              const x = extras.find((e) => e.id === k);
              return x ? pickExtra(x, wide) : null;
            })}
            {p.bundle && (
              <label className="item-option item-bundle">
                <input type="radio" name="item_pick" value="bundle" checked={isBundle} onChange={() => pickItem("bundle")} />
                {p.bundle.badge && <span className="pack-tag">{p.bundle.badge}</span>}
                {/* both products of the offer, side by side */}
                {p.bundle.scene ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.bundle.scene} alt="" width={120} height={74} className="bundle-scene" />
                ) : (
                <span className="bundle-pics" aria-hidden>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.cart?.products.rack?.img} alt="" className="item-photo" />
                  <span className="bp-plus">+</span>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.cart?.products.salad?.img} alt="" className="item-photo" />
                </span>
                )}
                <span>{p.bundle.title}</span>
                <small className="item-price">
                  {p.bundle.wasCents > 0 && <s className="item-was">{money(p.bundle.wasCents, p.currency)}</s>}
                  {`${money(p.bundle.priceCents, p.currency)}${p.bundle.includesDelivery ? t(" مع التوصيل") : ""}`}
                </small>
              </label>
            )}
          </div>
          {quantity}
        </fieldset>
      )}
      {/* a shop with one product has no product card to hold the quantity */}
      {(isCart || !hasPicker) && quantity}
      <input type="hidden" name="item" value={isCart ? "cart" : extra ? `x:${extra.id}` : isBundle ? "bundle" : isRack ? "rack" : "salad"} />
      {isCart && <input type="hidden" name="color" value="one" />}
      {isRack && <input type="hidden" name="color" value="rack" />}
      {extra && <input type="hidden" name="color" value="one" />}

      {!single && !isBundle && p.offers.length > 0 && (
        <fieldset className="field" ref={packRef}>
          <legend>{p.offers.length > 1 ? t("اختر العرض") : t("العرض")}</legend>
          <div className="pack-options">
            {p.offers.map((o) => (
              <label key={o.id} className="pack-option">
                {o.badge && <span className="pack-tag">{o.badge}</span>}
                <input type="radio" name="pack" value={o.id} checked={offerId === o.id} onChange={() => setOfferId(o.id)} />
                <span className="pack-dot" aria-hidden />
                <span className="pack-name">
                  {o.title}
                  <small>
                    {pieces(o.quantity)}{o.includesDelivery ? t(" · شامل التوصيل") : ""}
                  </small>
                </span>
                <span className="pack-price">{money(o.priceCents, p.currency)}</span>
              </label>
            ))}
          </div>
          {offer && <input type="hidden" name="offer" value={offer.id} />}
        </fieldset>
      )}

      {!single && (
      <fieldset className="field">
        <legend>{offer ? t("لون كل قطعة") : isBundle ? t("لون قطاعة السلطات") : t("اللون")}</legend>
        <div className={offer ? "unit-color" : undefined}>
          {offer && <span className="unit-label">{t("القطعة 1")}</span>}
          <div className="color-options">
            {available.map((c) => (
              <label key={c.key} className={`color-option swatch-${c.key}`}>
                <input
                  type="radio"
                  name="color"
                  value={c.key}
                  checked={color === c.key}
                  onChange={() => setColor(c.key)}
                  {...a11y("color")}
                />
                <span className="dot" aria-hidden />
                {c.label}
              </label>
            ))}
          </div>
        </div>
        {offer &&
          Array.from({ length: offer.quantity - 1 }, (_, k) => {
            const n = k + 2;
            const val = unitColors[n] ?? color;
            return (
              <div key={n} className="unit-color">
                <span className="unit-label">{t("القطعة {0}", n)}</span>
                <div className="color-options">
                  {available.map((c) => (
                    <label key={c.key} className={`color-option swatch-${c.key}`}>
                      <input
                        type="radio"
                        name={`color_${n}`}
                        value={c.key}
                        checked={val === c.key}
                        onChange={() =>
                          setUnitColors((u) => {
                            const x = [...u];
                            x[n] = c.key;
                            return x;
                          })
                        }
                      />
                      <span className="dot" aria-hidden />
                      {c.label}
                    </label>
                  ))}
                </div>
              </div>
            );
          })}
        {err("color")}
      </fieldset>
      )}

      {known && (
        <div className="field deliver-to">
          <span className="dt-pin" aria-hidden>
            <svg viewBox="0 0 24 24"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.4" /></svg>
          </span>
          <div>
            <small>{t("نوصّل إلى")}</small>
            <b dir="auto">{known.name}</b>
            <span dir="auto">{[known.area, known.address].join(" · ")}</span>
            <span>
              {p.zones.length > 1 && <>{p.zones.find((z) => z.key === zone)?.label} · </>}
              <bdi dir="ltr">{known.phone}</bdi>
            </span>
          </div>
          <button type="button" onClick={() => goTo("name")}>
            {t("تعديل")}
          </button>
        </div>
      )}
      <fieldset className="field contact-box" hidden={!!known}>
      <legend>{t("معلومات التوصيل")}</legend>
      <div className="field-row">
        <div className="field">
          <label htmlFor="name">{t("الاسم")}</label>
          <input id="name" name="name" required minLength={2} autoComplete="name" placeholder={t("الاسم الكامل")} defaultValue={values.name} onBlur={leave} maxLength={80} enterKeyHint="next" {...a11y("name")} />
          {err("name")}
        </div>

        <div className="field">
          <label htmlFor="phone">{t("الهاتف")}</label>
          <input
            id="phone"
            required
            pattern="[+0-9٠-٩ \(\)\-]{9,24}"
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            dir="ltr"
            placeholder="05X XXX XXXX"
            defaultValue={values.phone}
            onBlur={leave}
            maxLength={24}
            enterKeyHint="next"
            {...a11y("phone")}
          />
          {err("phone")}
        </div>
      </div>

      <div className="field">
        <label htmlFor="area">{t("المدينة / البلدة")}</label>
        <TownField
          zones={p.zones}
          onZone={setZone}
          id="area"
          required
          minLength={2}
          name="area"
          autoComplete="address-level2"
          placeholder={t("اكتب أول حرفين واختر")}
          defaultValue={values.area}
          onBlur={leave}
          maxLength={80}
          enterKeyHint="next"
          {...a11y("area")}
        />
        {err("area")}
      </div>

      {p.zones.length === 1 ? (
        <input type="hidden" name="zone" value={p.zones[0].key} />
      ) : (
        <div className="field" role="radiogroup" aria-labelledby="zone-label">
          <span className="field-label" id="zone-label">{t("منطقة التوصيل")}</span>
          <div className="zone-options">
            {p.zones.map((z) => (
              <label key={z.key} className="zone-option">
                <input type="radio" name="zone" value={z.key} checked={zone === z.key} onChange={() => setZone(z.key)} {...a11y("zone")} />
                <span className="zone-name">{z.label}</span>
                <span className="zone-fee">{deliveryIncluded ? (offer || isBundle ? t("مشمول في العرض") : t("مشمول في السعر")) : z.feeCents ? `+ ${money(z.feeCents, p.currency)}` : t("مشمول في السعر")}</span>
              </label>
            ))}
          </div>
          {err("zone")}
        </div>
      )}

      <div className="field">
        <label htmlFor="address">{t("العنوان")}</label>
        <input
          id="address"
          required
          minLength={2}
          name="address"
          autoComplete="street-address"
          defaultValue={values.address}
          onBlur={leave}
          maxLength={300}
          placeholder={t("الحي أو الشارع")}
          enterKeyHint="done"
          {...a11y("address")}
        />
        {err("address")}
      </div>
      </fieldset>
      <input type="hidden" name="note" value="" />

      <div className="summary" aria-live="polite">
        <strong className="summary-title">{t("ملخّص الطلب")}</strong>
        <div>
          <span>{isCart ? `${t("المنتجات")} (${pieces(ct.units)})` : extra ? `${extra.name} × ${qty}` : isBundle ? p.bundle!.title : offer ? offer.title : isRack ? `${p.rack!.name} × ${qty}` : t("السعر × {0}", qty)}</span>
          <span>{money(isCart ? ct.fullCents : subtotal, p.currency)}</span>
        </div>
        <div>
          <span>{t("التوصيل")}</span>
          <span>{isCart ? (!zone ? t("اختر المنطقة") : ct.extraDeliveryCents ? money(ct.extraDeliveryCents, p.currency) : ct.deliveryInPrice ? t("مشمول في السعر") : t("مجاني لهذا الطلب")) : deliveryIncluded ? (offer || isBundle ? t("مشمول في العرض") : t("مشمول في السعر")) : !zone ? t("اختر المنطقة") : fee === 0 ? (zoneFeeCents === 0 ? t("مشمول في السعر") : t("مجاني لهذا الطلب")) : money(fee, p.currency)}</span>
        </div>
        {isCart && ct.savedCents > 0 && (
          <div className="cs-save">
            <span>{t("توفير: توصيل واحد لكل الطلب")}</span>
            <span>−{money(ct.savedCents, p.currency)}</span>
          </div>
        )}
        {offCents > 0 && (
          <div className="cs-save">
            <span>{t("وفّرت من الخصومات")}</span>
            <span>{money(offCents, p.currency)}</span>
          </div>
        )}
        <div className="summary-total">
          <span>{t("الإجمالي عند الاستلام")}</span>
          <strong>{money(total, p.currency)}</strong>
        </div>
      </div>

      <p className="cod-note" id="cod-note">
        <strong>{t("الدفع نقداً عند الاستلام.")}</strong>{" "}{t("لا تحتاج إلى بطاقة، ولن نطلب منك أي بيانات دفع.")}
      </p>

      {p.whatsappCheckout && (
        <p className="wa-reminder" role="note">
          <WhatsAppIcon /> <span><strong>{t("مهم:")}</strong>{" "}{t("نحفظ طلبك أولاً، ثم نفتح واتساب. اضغط «إرسال» هناك لتأكيد الطلب.")}</span>
        </p>
      )}

      {state.status === "error" && (
        <p className="form-error" role="alert" ref={errorRef} tabIndex={-1}>
          {t(state.message)}
        </p>
      )}

      {left && (
        <p className={`form-left${left.length ? "" : " is-ready"}`}>
          {left.length ? (
            <>
              {t("باقي:")}{" "}
              {left.map((f) => (
                <button key={f} type="button" onClick={() => goTo(f)}>
                  {t(FIELD_NAME[f] ?? "")}
                </button>
              ))}
            </>
          ) : (
            <>
              <CheckIcon /> {t("كل شيء جاهز")}
            </>
          )}
        </p>
      )}

      <button
        type="submit"
        className={`btn btn-block ${p.whatsappCheckout ? "btn-whatsapp" : "btn-primary"}${drive === 1 ? " is-truck" : ""}`}
        disabled={pending || drive === 1}
        aria-busy={pending || drive === 1}
      >
        {drive === 1 && <TruckRide />}
        {p.whatsappCheckout && !pending && <WhatsAppIcon />}
        {pending
          ? p.whatsappCheckout
            ? t("جارٍ فتح واتساب…")
            : t("جارٍ إرسال الطلب…")
          : p.whatsappCheckout
            ? t("احفظ الطلب وافتح واتساب — {0}", money(total, p.currency))
            : t("تأكيد الطلب — {0}", money(total, p.currency))}
      </button>
    </form>
  );
}

/** The order button becomes a little delivery truck that drives off the screen. */
function TruckRide() {
  return (
    <span className="truck-ride" aria-hidden>
      <span className="truck-road" />
      <span className="truck-go">
        <span className="truck-puff" />
        <span className="truck-puff p2" />
        <svg className="truck-svg" viewBox="0 0 72 44" width="72" height="44">
          <rect x="24" y="5" width="44" height="26" rx="4" fill="var(--accent)" />
          <text x="46" y="23" textAnchor="middle" fontSize="13" fontWeight="800" fill="#fff" fontFamily="system-ui, sans-serif">P</text>
          <path d="M24 12H13.5a3 3 0 0 0-2.4 1.2L4.6 21.8A3 3 0 0 0 4 23.6V31a2 2 0 0 0 2 2h18z" fill="#fff" />
          <path d="M20 15h-6l-5 6.5h11z" fill="#1d2a36" />
          <rect x="4" y="27" width="3" height="3" rx="1" fill="#ffd28a" />
          <g className="truck-wheel">
            <circle cx="15" cy="35" r="6" fill="#141414" stroke="#6b6b6b" strokeWidth="1.5" />
            <circle cx="15" cy="35" r="2.4" fill="#cfd3d8" />
            <rect x="14.4" y="29.5" width="1.2" height="3" fill="#cfd3d8" />
          </g>
          <g className="truck-wheel">
            <circle cx="55" cy="35" r="6" fill="#141414" stroke="#6b6b6b" strokeWidth="1.5" />
            <circle cx="55" cy="35" r="2.4" fill="#cfd3d8" />
            <rect x="54.4" y="29.5" width="1.2" height="3" fill="#cfd3d8" />
          </g>
        </svg>
      </span>
    </span>
  );
}
