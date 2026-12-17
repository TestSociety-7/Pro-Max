import { createHash } from "node:crypto";

/** The visitor's IP. On Vercel x-real-ip is set by the platform and cannot be faked by the visitor. */
export function clientIp(h: Headers): string {
  return h.get("x-real-ip") || (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";
}

/** A short hash of the IP, for rate limits (the IP itself is never stored). */
export function ipKey(h: Headers): string {
  return createHash("sha256").update(clientIp(h)).digest("base64url").slice(0, 16);
}
