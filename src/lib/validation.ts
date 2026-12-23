// Shared order-form validation. Runs on the server (authoritative) and in the
// browser (for instant inline errors). Messages are Arabic because the
// storefront is Arabic.

export type OrderInput = {
  name: string;
  phone: string;
  address: string;
  area: string;
  note: string;
  color: string;
  quantity: number;
  zone: string;
};

export type FieldErrors = Partial<Record<keyof OrderInput, string>>;

const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

/** Convert Arabic-Indic / Persian digits to ASCII so phone numbers store consistently. */
export function normalizeDigits(s: string): string {
  return s.replace(/[٠-٩۰-۹]/g, (d) => {
    const i = AR_DIGITS.indexOf(d);
    return String(i >= 0 ? i : FA_DIGITS.indexOf(d));
  });
}

export function cleanPhone(raw: string): string {
  return normalizeDigits(raw).replace(/[^\d+]/g, "").replace(/(?!^)\+/g, "");
}

/** The number the way WhatsApp links need it: country code, digits only (customers write 05X…).
 *  059 / 056 are Palestinian networks (970), the rest are 972. */
export function whatsappDigits(raw: string): string {
  let d = cleanPhone(raw).replace("+", "").replace(/^00/, "");
  const country = d.match(/^97[02]/)?.[0] ?? "";
  if (country) return country + d.slice(3).replace(/^0/, "");
  if (d.startsWith("0")) d = d.slice(1);
  else if (!/^5\d{8}$/.test(d)) return d; // another country, already complete
  return (/^5[69]/.test(d) ? "970" : "972") + d;
}

const ZONES = ["inside", "westbank"];

export function validateOrder(
  input: OrderInput,
  opts: { maxPerOrder: number; colors: string[] },
): FieldErrors {
  const e: FieldErrors = {};
  const name = input.name.trim();
  if (name.length < 2) e.name = "من فضلك اكتب اسمك.";
  else if (name.length > 80) e.name = "الاسم طويل جداً.";

  const digits = cleanPhone(input.phone).replace("+", "");
  if (!digits) e.phone = "من فضلك اكتب رقم هاتفك.";
  else if (digits.startsWith("05") && digits.length !== 10) e.phone = "رقم الجوال 10 أرقام ويبدأ بـ 05.";
  else if (digits.length < 8 || digits.length > 15) e.phone = "رقم الهاتف غير صحيح. تأكد من الأرقام.";

  const address = input.address.trim();
  if (address.length < 2) e.address = "اكتب العنوان (الحي أو الشارع).";
  else if (address.length > 300) e.address = "العنوان طويل جداً.";

  const area = input.area.trim();
  if (area.length < 2) e.area = "اكتب المدينة أو البلدة.";
  else if (area.length > 80) e.area = "اسم المدينة طويل جداً.";
  if (input.note.trim().length > 300) e.note = "الملاحظة طويلة جداً.";

  if (!opts.colors.includes(input.color)) e.color = "اختر اللون.";

  const q = input.quantity;
  if (!Number.isInteger(q) || q < 1) e.quantity = "الكمية يجب أن تكون 1 على الأقل.";
  else if (q > opts.maxPerOrder) e.quantity = `الحد الأقصى ${opts.maxPerOrder} قطع في الطلب الواحد.`;

  if (!ZONES.includes(input.zone)) e.zone = "اختر منطقة التوصيل.";
  return e;
}
