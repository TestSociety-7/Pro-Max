"use server";

import { headers } from "next/headers";
import { createHash } from "node:crypto";
import { nameForPhone, rateLimited, tokensForPhone } from "@/lib/ops";

export type LookupState = { message?: string; found?: { t: string; ref: string }[]; name?: string };

async function ipKey() {
  const h = await headers();
  const ip = h.get("x-real-ip") || (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";
  return createHash("sha256").update(ip).digest("base64url").slice(0, 16);
}

/** The phone used at checkout → that phone's orders (they join «طلباتي» on this device). No account needed. */
export async function lookupOrder(_prev: LookupState, fd: FormData): Promise<LookupState> {
  const phone = String(fd.get("phone") ?? "").slice(0, 30);
  if (phone.replace(/\D/g, "").length < 9) return { message: "اكتب رقم الهاتف الذي طلبت به." };
  if (await rateLimited(`track:${await ipKey()}`, 10, 15 * 60_000)) return { message: "محاولات كثيرة. حاول بعد 15 دقيقة." };
  try {
    const found = await tokensForPhone(phone);
    if (!found.length) return { message: "لم نجد طلبات بهذا الرقم. تأكد منه وحاول مجدداً." };
    return { found, name: await nameForPhone(phone).catch(() => "") };
  } catch (e) {
    console.error("lookupOrder", e);
    return { message: "تعذّر البحث الآن. حاول بعد قليل." };
  }
}
