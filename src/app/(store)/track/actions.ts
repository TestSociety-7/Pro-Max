"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createHash } from "node:crypto";
import { rateLimited, tokenForRefAndPhone } from "@/lib/ops";

export type LookupState = { message?: string };

async function ipKey() {
  const h = await headers();
  const ip = h.get("x-real-ip") || (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";
  return createHash("sha256").update(ip).digest("base64url").slice(0, 16);
}

/** Order number + the phone used at checkout → the order's private tracking page. No account needed. */
export async function lookupOrder(_prev: LookupState, fd: FormData): Promise<LookupState> {
  const ref = String(fd.get("ref") ?? "").slice(0, 20);
  const phone = String(fd.get("phone") ?? "").slice(0, 30);
  if (!ref.trim() || !phone.trim()) return { message: "اكتب رقم الطلب ورقم الهاتف." };
  if (await rateLimited(`track:${await ipKey()}`, 10, 15 * 60_000)) return { message: "محاولات كثيرة. حاول بعد 15 دقيقة." };
  let token: string | null = null;
  try {
    token = await tokenForRefAndPhone(ref, phone);
  } catch (e) {
    console.error("lookupOrder", e);
    return { message: "تعذّر البحث الآن. حاول بعد قليل." };
  }
  if (!token) return { message: "لم نجد طلباً بهذا الرقم وهذا الهاتف. تأكد منهما وحاول مجدداً." };
  redirect(`/track/${token}`);
}
