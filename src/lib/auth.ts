import "server-only";
import { createHmac, scryptSync, timingSafeEqual, createHash, randomBytes } from "node:crypto";
import { adminSessionUser, createAdminSession, deleteAdminSession, deleteAllAdminSessions, readContent, writeContent } from "./db";
import { findStaffForLogin, getStaff, listStaffForLogin, MAIN_USERNAME, type Actor } from "./ops";
import { homeFor, isRole, permsFor, type Perm, type Role } from "./roles";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

// Staff sign-in. The main login (username "admin" or empty + ADMIN_PASSWORD_HASH from the
// environment) is the developer account with full access. Owner, employee and driver
// accounts live in the staff_users table with scrypt password hashes. Every page and
// server action checks the account's permissions on the server.

// "__Host-" cookies can only be set over HTTPS, for this exact host, on path "/".
const COOKIE = process.env.NODE_ENV === "production" ? "__Host-pm_admin" : "pm_admin";
// The owner asked to stay signed in; sessions still end on logout or "sign out of all devices".
// 400 days is the longest a browser keeps a cookie; signing in again within that
// time starts a new 400 days.
const SESSION_HOURS = 24 * 400;

export class AuthConfigError extends Error {}

function secret(): Buffer {
  const s = process.env.SESSION_SECRET ?? "";
  if (s.length < 32) throw new AuthConfigError("المتغير SESSION_SECRET غير موجود أو أقصر من 32 حرفاً.");
  return Buffer.from(s);
}

export function authConfigProblem(): string | null {
  if ((process.env.SESSION_SECRET ?? "").length < 32)
    return "المتغير SESSION_SECRET غير موجود أو أقصر من 32 حرفاً.";
  if (!(process.env.ADMIN_PASSWORD_HASH ?? "").startsWith("scrypt:"))
    return "المتغير ADMIN_PASSWORD_HASH غير موجود. أضفه في إعدادات Vercel ثم أعد النشر.";
  return null;
}

export function verifyPassword(password: string): boolean {
  return verifyHash(password, process.env.ADMIN_PASSWORD_HASH ?? "");
}

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const key = scryptSync(password, salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p, maxmem: 64 * 1024 * 1024 });
  return ["scrypt", SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString("base64url"), key.toString("base64url")].join(":");
}

// used for unknown usernames so a wrong username takes as long as a wrong password
let dummyHash = "";
const DUMMY_HASH = () => (dummyHash ||= hashPassword(randomBytes(8).toString("hex")));

export function verifyHash(password: string, stored: string): boolean {
  const parts = stored.split(":");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [, nS, rS, pS, saltS, keyS] = parts;
  const N = Number(nS), r = Number(rS), p = Number(pS);
  if (!Number.isInteger(N) || !Number.isInteger(r) || !Number.isInteger(p)) return false;
  const expected = Buffer.from(keyS, "base64url");
  const actual = scryptSync(password, Buffer.from(saltS, "base64url"), expected.length, {
    N,
    r,
    p,
    maxmem: 64 * 1024 * 1024,
  });
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** Changes whenever the password hash changes, so rotating it signs everyone out. */
function credentialVersion(): string {
  return createHash("sha256").update(process.env.ADMIN_PASSWORD_HASH ?? "").digest("base64url").slice(0, 12);
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

export type Staff = {
  /** 0 = the main developer login */
  id: number;
  name: string;
  username: string;
  role: Role;
  perms: Perm[];
  main: boolean;
};

// The main login's role. Developer by default; the developer can make it another role
// (person 2026-12-06: the new "Dev" account became the developer, the main login the owner).
let lastMainRole: Role | null = null;
export async function getMainRole(): Promise<Role> {
  const v = (await readContent("main_account")) as { role?: unknown } | null;
  const r: Role = isRole(v?.role) ? v.role : "developer";
  lastMainRole = r;
  return r;
}
export async function setMainRole(role: Role) {
  await writeContent("main_account", { role });
  lastMainRole = role;
}
function mainStaff(role: Role): Staff {
  return {
    id: 0,
    name: role === "developer" ? "المطوّر" : "الحساب الرئيسي",
    username: MAIN_USERNAME,
    role,
    perms: permsFor(role),
    main: true,
  };
}
async function MAIN(): Promise<Staff> {
  return mainStaff(await getMainRole());
}

/** Check a username + password. Returns the account, or null. */
/**
 * Password-only sign-in (the person's choice, 2026-12-06): the password alone says which account
 * it is, so every account has its own password (checked when it is set). The username is only a
 * name shown inside the panel.
 */
export async function checkPasswordLogin(password: string): Promise<Staff | null> {
  if (verifyPassword(password)) return MAIN();
  const rows = await listStaffForLogin();
  for (const row of rows) {
    if (!verifyHash(password, row.passwordHash)) continue;
    if (!row.active) return null;
    return { id: row.id, name: row.name, username: row.username, role: row.role, perms: permsFor(row.role, row.perms), main: false };
  }
  return null;
}

/** Is this password already the main password or another account's? */
export async function passwordTaken(password: string, exceptId = -1): Promise<boolean> {
  if (verifyPassword(password)) return true;
  const rows = await listStaffForLogin();
  return rows.some((r) => r.id !== exceptId && verifyHash(password, r.passwordHash));
}

export async function checkLogin(username: string, password: string): Promise<Staff | null> {
  const u = username.trim().toLowerCase();
  if (!u || u === MAIN_USERNAME) return verifyPassword(password) ? MAIN() : null;
  const row = await findStaffForLogin(u);
  const ok = verifyHash(password, row?.passwordHash ?? DUMMY_HASH());
  if (!row || !ok || !row.active) return null;
  return { id: row.id, name: row.name, username: row.username, role: row.role, perms: permsFor(row.role, row.perms), main: false };
}

export async function startSession(staff?: Staff) {
  staff ??= await MAIN();
  const exp = Date.now() + SESSION_HOURS * 3600 * 1000;
  const sid = randomBytes(24).toString("base64url");
  const agent = (await headers()).get("user-agent") ?? "";
  await createAdminSession(sid, exp, agent, staff.main ? "" : String(staff.id));
  const v = staff.main ? credentialVersion() : "s";
  const payload = Buffer.from(JSON.stringify({ exp, v, sid, u: staff.id })).toString("base64url");
  const value = `${payload}.${sign(payload)}`;
  (await cookies()).set(COOKIE, value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    // "lax" so the cookie is also sent when the admin is opened from a link in
    // another app (WhatsApp, a notification, the home-screen icon). With "strict"
    // those visits arrived without the cookie and showed the login page.
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_HOURS * 3600,
  });
}

type SessionData = { exp: number; v: string; sid: string; u: number };

async function readSession(): Promise<SessionData | null> {
  if (authConfigProblem()) return null;
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw || raw.length > 600) return null;
  const [payload, sig] = raw.split(".");
  if (!payload || !sig) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString()) as SessionData;
    // sessions from before accounts existed have no "u": they are the main login
    const u = data.u === undefined ? 0 : data.u;
    if (!Number.isInteger(u) || u < 0) return null;
    if (!(data.exp > Date.now() && typeof data.sid === "string")) return null;
    if (u === 0 && data.v !== credentialVersion()) return null;
    return { ...data, u };
  } catch {
    return null;
  }
}

export async function endSession() {
  const s = await readSession();
  if (s) await deleteAdminSession(s.sid).catch(() => {});
  (await cookies()).delete(COOKIE);
}

/** Sign out every device, including this one. */
export async function endAllSessions() {
  await deleteAllAdminSessions();
  (await cookies()).delete(COOKIE);
}

/** The signed-in account for this request (or null). */
export const currentStaff = cache(async (): Promise<Staff | null> => {
  const s = await readSession();
  if (!s) return null;
  let sessionUser: string | null;
  try {
    sessionUser = await adminSessionUser(s.sid);
  } catch (e) {
    // A brief database hiccup must not sign the main account out. The cookie is signed
    // and unexpired, so keep it in; other accounts need the database to know their role.
    console.error("admin session check failed:", e);
    // the role is not known without the database: the last one seen, else the smaller owner role
    return s.u === 0 ? mainStaff(lastMainRole ?? "owner") : null;
  }
  if (sessionUser === null || sessionUser !== (s.u === 0 ? "" : String(s.u))) return null;
  if (s.u === 0) {
    try {
      return await MAIN();
    } catch {
      return mainStaff(lastMainRole ?? "owner");
    }
  }
  const u = await getStaff(s.u).catch(() => null);
  if (!u || !u.active) return null;
  return { id: u.id, name: u.name, username: u.username, role: u.role, perms: permsFor(u.role, u.perms), main: false };
});

export async function isAdmin(): Promise<boolean> {
  return !!(await currentStaff());
}

/** Any signed-in account (pages for every role). */
export async function requireStaff(): Promise<Staff> {
  const s = await currentStaff();
  if (!s) redirect("/admin/login");
  return s;
}

export function can(s: Staff, p: Perm): boolean {
  return s.perms.includes(p);
}

/** Call at the top of admin pages and server actions. Without the permission the account goes to its own home. */
export async function requirePerm(p: Perm): Promise<Staff> {
  const s = await requireStaff();
  if (!can(s, p)) redirect(homeFor(s.role) !== "/admin" ? homeFor(s.role) : p === "orders.view" ? "/admin/no-access" : "/admin");
  return s;
}

/** Owner / developer pages (products, offers, settings…). Kept for the existing pages. */
export async function requireAdmin(): Promise<Staff> {
  return requirePerm("settings.manage");
}

export async function actorOf(s: Staff): Promise<Actor> {
  return { id: s.id, name: s.name, role: s.role, ip: await clientKey().catch(() => "") };
}

export async function clientKey(): Promise<string> {
  const h = await headers();
  // on Vercel x-real-ip is set by the platform and cannot be faked by the visitor
  const ip = h.get("x-real-ip") || (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  return createHash("sha256").update(ip).digest("base64url").slice(0, 16);
}
