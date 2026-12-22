import { NextResponse, type NextRequest } from "next/server";
import { isLang, LANG_COOKIE, LANG_HEADER } from "@/lib/i18n/core";

/**
 * ?lang=he opens the store in that language and remembers it on this phone. The switch in the top
 * bar uses it, and Google reads each language at its own address (it keeps no cookies).
 */
export function proxy(req: NextRequest) {
  const lang = req.nextUrl.searchParams.get("lang");
  if (!isLang(lang)) return NextResponse.next();
  const headers = new Headers(req.headers);
  headers.set(LANG_HEADER, lang);
  const res = NextResponse.next({ request: { headers } });
  res.cookies.set(LANG_COOKIE, lang, { path: "/", maxAge: 34_560_000, sameSite: "lax", secure: req.nextUrl.protocol === "https:" });
  return res;
}

export const config = { matcher: [{ source: "/((?!api|admin|_next|media).*)", has: [{ type: "query", key: "lang" }] }] };
