import { cleanSeason, type SeasonSetting } from "./season";
import { cleanHolidays, holidayNow, previewHoliday, runningDiscounts, type HolidayKind, type Holidays } from "./holiday";
import "server-only";
import { cleanPhone } from "./validation";
import { randomBytes } from "node:crypto";
import {
  DEFAULT_PRODUCT,
  DEFAULT_SETTINGS,
  type OrderStatus,
  type ProductContent,
  type StoreSettings,
  withDefaults,
  cleanOffers,
  DEFAULT_OFFERS,
  type Offer,
  DEFAULT_RACK,
  type RackContent,
  cleanBundle,
  type BundleContent,
  cleanCustomProducts,
  cleanDiscounts, discounted, liveDiscount, type Discounts, withBuiltins, cleanImages, cleanShelf, type Shelf,
  type CustomProduct,
  MEDIA_ID,
  type WaMark,
} from "./content";

// Storage adapter. Works with either:
//  - libSQL / SQLite: a local file in development, Turso in production
//  - Postgres: e.g. Neon or Supabase connected from Vercel → Storage
// The connection is found from the environment variables those integrations set,
// so whichever database is connected in Vercel is picked up without code changes.

type Row = Record<string, unknown>;
type Arg = string | number | null;
interface Store {
  kind: "libsql" | "postgres";
  query(sql: string, args?: Arg[]): Promise<Row[]>;
}

class DbNotConfiguredError extends Error {}

type DbConfig =
  | { kind: "libsql"; url: string; authToken?: string; source: string }
  | { kind: "postgres"; url: string; source: string }
  | { kind: "none"; reason: string };

const isPg = (v?: string) => !!v && /^postgres(ql)?:\/\//i.test(v);
const isLibsql = (v?: string) => !!v && /^(libsql|wss?|https?):\/\//i.test(v) && !isPg(v);

/** Figure out which database to use from environment variables. */
function resolveDbConfig(): DbConfig {
  const env = process.env;
  const keys = Object.keys(env);

  // 0. Preview deployments can use their own copy of the database (set PREVIEW_DATABASE_URL
  //    for the Preview environment only), so testing never touches live orders.
  if (env.VERCEL_ENV === "preview" && env.PREVIEW_DATABASE_URL) {
    const u = env.PREVIEW_DATABASE_URL;
    if (isPg(u)) return { kind: "postgres", url: u, source: "PREVIEW_DATABASE_URL" };
    if (isLibsql(u)) return { kind: "libsql", url: u, authToken: env.PREVIEW_DATABASE_AUTH_TOKEN || undefined, source: "PREVIEW_DATABASE_URL" };
  }

  // 1. Explicit
  if (isPg(env.DATABASE_URL)) return { kind: "postgres", url: env.DATABASE_URL!, source: "DATABASE_URL" };
  if (env.DATABASE_URL && (isLibsql(env.DATABASE_URL) || env.DATABASE_URL.startsWith("file:")))
    return { kind: "libsql", url: env.DATABASE_URL, authToken: env.DATABASE_AUTH_TOKEN || env.TURSO_AUTH_TOKEN || undefined, source: "DATABASE_URL" };

  // 2. Turso (Vercel Marketplace may add a custom prefix, e.g. STORAGE_TURSO_DATABASE_URL)
  const tursoKey = keys.find((k) => k.endsWith("TURSO_DATABASE_URL") && isLibsql(env[k]));
  if (tursoKey) {
    const prefix = tursoKey.slice(0, -"TURSO_DATABASE_URL".length);
    const token = env[`${prefix}TURSO_AUTH_TOKEN`] || env.TURSO_AUTH_TOKEN || keys.map((k) => (k.endsWith("TURSO_AUTH_TOKEN") ? env[k] : undefined)).find(Boolean);
    return { kind: "libsql", url: env[tursoKey]!, authToken: token || undefined, source: tursoKey };
  }

  // 3. Postgres (Neon / Supabase / Vercel Postgres, possibly prefixed)
  const pgKey =
    ["POSTGRES_URL", "DATABASE_URL_UNPOOLED", "POSTGRES_PRISMA_URL"].find((k) => isPg(env[k])) ??
    keys.find((k) => /(DATABASE_URL|POSTGRES_URL)$/.test(k) && isPg(env[k]));
  if (pgKey) return { kind: "postgres", url: env[pgKey]!, source: pgKey };

  // 4. Any libsql:// value
  const anyLibsql = keys.find((k) => env[k]?.startsWith("libsql://"));
  if (anyLibsql) return { kind: "libsql", url: env[anyLibsql]!, authToken: env.TURSO_AUTH_TOKEN, source: anyLibsql };

  // 5. Local development fallback. Vercel's filesystem is read-only, so not there.
  if (env.VERCEL) {
    return {
      kind: "none",
      reason:
        "لا توجد قاعدة بيانات متصلة. في Vercel افتح Storage وأنشئ قاعدة Neon أو Turso واربطها بهذا المشروع ثم أعد النشر.",
    };
  }
  return { kind: "libsql", url: "file:./data/promax.db", source: "local file" };
}

let store: Store | null = null;
let ready: Promise<void> | null = null;

const NOT_CONNECTED = new Set(["CONNECT_TIMEOUT", "ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN"]);

async function makeStore(): Promise<Store> {
  const cfg = resolveDbConfig();
  if (cfg.kind === "none") throw new DbNotConfiguredError(cfg.reason);
  if (cfg.kind === "postgres") {
    const { default: postgres } = await import("postgres");
    const sql = postgres(cfg.url, { ssl: /localhost|127\.0\.0\.1/.test(cfg.url) ? false : "require", max: 3, prepare: false,
      // Neon closes idle connections after a few minutes. Dropping ours first means
      // the next request opens a fresh one instead of failing on a dead socket
      // (that failure used to sign the admin out every few hours).
      idle_timeout: 20,
      // a connection that has not opened in 8 seconds will not open: give up and try a new one (below)
      connect_timeout: 8,
      // "already exists, skipping" notices from the startup checks are not errors
      onnotice: () => {},
    });
    return {
      kind: "postgres",
      async query(text, args = []) {
        let i = 0;
        const pgText = text.replace(/\?/g, () => `$${++i}`);
        const run = () => sql.unsafe(pgText, args as never[]) as unknown as Promise<Row[]>;
        // one more try when the connection never opened, so nothing can have run twice
        return run().catch((err) => (NOT_CONNECTED.has(String((err as { code?: string })?.code)) ? run() : Promise.reject(err)));
      },
    };
  }
  const { createClient } = await import("@libsql/client");
  const c = createClient({ url: cfg.url, authToken: cfg.authToken });
  return {
    kind: "libsql",
    async query(text, args = []) {
      const rs = await c.execute({ sql: text, args });
      return rs.rows as unknown as Row[];
    },
  };
}

async function migrate(s: Store) {
  const pk = s.kind === "postgres" ? "SERIAL PRIMARY KEY" : "INTEGER PRIMARY KEY AUTOINCREMENT";
  const big = s.kind === "postgres" ? "BIGINT" : "INTEGER";
  const stmts = [
    `CREATE TABLE IF NOT EXISTS content (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS orders (
      id ${pk},
      ref TEXT NOT NULL UNIQUE,
      idempotency_key TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      address TEXT NOT NULL,
      area TEXT NOT NULL DEFAULT '',
      note TEXT NOT NULL DEFAULT '',
      color TEXT NOT NULL DEFAULT '',
      quantity INTEGER NOT NULL,
      unit_price_cents ${big} NOT NULL,
      delivery_fee_cents ${big} NOT NULL,
      total_cents ${big} NOT NULL,
      currency TEXT NOT NULL,
      product_name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'new',
      status_updated_at TEXT NOT NULL,
      admin_note TEXT NOT NULL DEFAULT ''
    )`,
    `CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status, created_at)`,
    `CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at)`,
    `CREATE TABLE IF NOT EXISTS login_attempts (
      id ${pk},
      attempt_key TEXT NOT NULL,
      attempted_at ${big} NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS idx_login_attempts ON login_attempts(attempt_key, attempted_at)`,
    `CREATE TABLE IF NOT EXISTS push_subs (
      endpoint TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS admin_sessions (
      id TEXT PRIMARY KEY,
      created_at ${big} NOT NULL,
      expires_at ${big} NOT NULL,
      last_seen ${big} NOT NULL,
      agent TEXT NOT NULL DEFAULT ''
    )`,
    `CREATE TABLE IF NOT EXISTS presence (
      id TEXT PRIMARY KEY,
      last_seen ${big} NOT NULL,
      path TEXT NOT NULL DEFAULT ''
    )`,
    // photos of products added from the admin (no extra storage service needed)
    `CREATE TABLE IF NOT EXISTS media (
      id TEXT PRIMARY KEY,
      mime TEXT NOT NULL,
      data TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`,
  ];
  // staff accounts, order history, audit log and customer notifications (all additive:
  // the live site keeps working on the same database before and after this code ships)
  stmts.push(
    `CREATE TABLE IF NOT EXISTS staff_users (
      id ${pk},
      name TEXT NOT NULL,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL,
      perms TEXT NOT NULL DEFAULT '[]',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS order_events (
      id ${pk},
      order_id INTEGER NOT NULL,
      at TEXT NOT NULL,
      kind TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT '',
      actor_id INTEGER NOT NULL DEFAULT 0,
      actor_name TEXT NOT NULL DEFAULT '',
      actor_role TEXT NOT NULL DEFAULT '',
      public_text TEXT NOT NULL DEFAULT '',
      detail TEXT NOT NULL DEFAULT ''
    )`,
    `CREATE INDEX IF NOT EXISTS idx_order_events ON order_events(order_id, id)`,
    `CREATE TABLE IF NOT EXISTS audit_log (
      id ${pk},
      at TEXT NOT NULL,
      actor_id INTEGER NOT NULL DEFAULT 0,
      actor_name TEXT NOT NULL DEFAULT '',
      actor_role TEXT NOT NULL DEFAULT '',
      action TEXT NOT NULL,
      target TEXT NOT NULL DEFAULT '',
      detail TEXT NOT NULL DEFAULT '',
      ip TEXT NOT NULL DEFAULT ''
    )`,
    `CREATE INDEX IF NOT EXISTS idx_audit_at ON audit_log(at)`,
    `CREATE TABLE IF NOT EXISTS customer_push_subs (
      endpoint TEXT PRIMARY KEY,
      order_id INTEGER NOT NULL,
      data TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS idx_customer_push ON customer_push_subs(order_id)`,
    // which orders each phone follows. customer_push_subs keeps one row per phone, so a customer
    // with two orders only heard about one of them; this table holds every (phone, order) pair
    `CREATE TABLE IF NOT EXISTS order_push (
      endpoint TEXT NOT NULL,
      order_id INTEGER NOT NULL,
      data TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (endpoint, order_id)
    )`,
    `CREATE INDEX IF NOT EXISTS idx_order_push ON order_push(order_id)`,
    // phones that turned on notifications from the question on entering the store (person 2026-12-18);
    // kept apart from orders so cleaning orders never removes them
    `CREATE TABLE IF NOT EXISTS visitor_push (
      endpoint TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`,
    // each phone's answer to «تفعيل الإشعارات؟» (anonymous random id, no personal data)
    `CREATE TABLE IF NOT EXISTS notif_answers (
      device TEXT PRIMARY KEY,
      answer TEXT NOT NULL,
      platform TEXT NOT NULL DEFAULT 'other',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    // phones that opened the store from the home-screen icon (person 2026-12-17); anonymous id only
    // each broadcast from «إرسال إشعار»: how many phones the push services accepted, showed and opened
    `CREATE TABLE IF NOT EXISTS push_stats (
      tag TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      sent_at TEXT NOT NULL,
      devices INTEGER NOT NULL DEFAULT 0,
      accepted INTEGER NOT NULL DEFAULT 0,
      shown INTEGER NOT NULL DEFAULT 0,
      opened INTEGER NOT NULL DEFAULT 0
    )`,
    // a message shown inside the store to people browsing it (person 2026-12-17)
    `CREATE TABLE IF NOT EXISTS site_messages (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      url TEXT NOT NULL,
      created_at TEXT NOT NULL,
      until_at TEXT NOT NULL,
      online INTEGER NOT NULL DEFAULT 0,
      shown INTEGER NOT NULL DEFAULT 0,
      opened INTEGER NOT NULL DEFAULT 0
    )`,
    // last time the manager opened each customer's chat from «رسالة للزبائن» (person 2026-12-22)
    `CREATE TABLE IF NOT EXISTS customer_wa (
      phone_key TEXT PRIMARY KEY,
      at TEXT NOT NULL
    )`,
    // cart and favourites of each customer's phone, by a random id (person 2026-12-22)
    `CREATE TABLE IF NOT EXISTS saved_carts (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS app_installs (
      device TEXT PRIMARY KEY,
      platform TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS rate_hits (
      id ${pk},
      hit_key TEXT NOT NULL,
      hit_at ${big} NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS idx_rate_hits ON rate_hits(hit_key, hit_at)`,
  );
  for (const q of stmts) await s.query(q);
  // the exact WhatsApp message of each order, for the admin's copy button
  // and whether WhatsApp opened after checkout (wa_track = 1 for orders placed since this was saved)
  const added = [
    ["wa_text", "TEXT NOT NULL DEFAULT ''"],
    ["wa_track", "INTEGER NOT NULL DEFAULT 0"],
    ["wa_opened_at", "TEXT NOT NULL DEFAULT ''"],
    // secure tracking link for the customer (random, unguessable)
    ["track_token", "TEXT NOT NULL DEFAULT ''"],
    ["driver_id", "INTEGER NOT NULL DEFAULT 0"],
    ["driver_accepted_at", "TEXT NOT NULL DEFAULT ''"],
    ["delivery_note", "TEXT NOT NULL DEFAULT ''"],
    ["fail_reason", "TEXT NOT NULL DEFAULT ''"],
    ["payment_method", "TEXT NOT NULL DEFAULT 'cod'"],
    // delivery company account the order is handed to, and when the warehouse had it ready
    ["company_id", "INTEGER NOT NULL DEFAULT 0"],
    ["ready_at", "TEXT NOT NULL DEFAULT ''"],
    // short tracking link /t/<code> for the customer
    ["short_code", "TEXT NOT NULL DEFAULT ''"],
    // «سلتي»: the products of a cart order as JSON ('' = a single-product order)
    ["cart_items", "TEXT NOT NULL DEFAULT ''"],
    // «وصلت» / «ما وصلت»: the admin's own mark for the WhatsApp message (person 2026-12-22)
    ["wa_received", "TEXT NOT NULL DEFAULT ''"],
    // «دورك الآن»: the last call to confirm the order, and when to call again (person 2026-12-22)
    ["call_result", "TEXT NOT NULL DEFAULT ''"],
    ["call_again_at", "TEXT NOT NULL DEFAULT ''"],
    ["call_count", "INTEGER NOT NULL DEFAULT 0"],
  ];
  await addColumns(s, "orders", added);
  // which account a sign-in / a phone with notifications belongs to ('' = the main developer login)
  await addColumns(s, "admin_sessions", [["user_id", "TEXT NOT NULL DEFAULT ''"]]);
  await addColumns(s, "push_subs", [["user_id", "TEXT NOT NULL DEFAULT ''"]]);
  // Admin notifications per ACCOUNT: one phone can be on for one account and off for another.
  await s.query(`CREATE TABLE IF NOT EXISTS staff_push (
      endpoint TEXT NOT NULL,
      user_id TEXT NOT NULL DEFAULT '',
      data TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (endpoint, user_id)
    )`);
  const moved = await s.query(`SELECT 1 FROM content WHERE id = 'staff_push_moved'`);
  if (!moved.length) {
    // one-time copy of the phones that already had notifications on (old table is left as it was)
    await s.query(
      `INSERT INTO staff_push (endpoint, user_id, data, created_at) SELECT endpoint, user_id, data, created_at FROM push_subs WHERE 1 = 1
       ON CONFLICT (endpoint, user_id) DO NOTHING`,
    );
    await s.query(`INSERT INTO content (id, data, updated_at) VALUES ('staff_push_moved', '1', ?) ON CONFLICT (id) DO NOTHING`, [
      new Date().toISOString(),
    ]);
  }
  // drivers that belong to a delivery company account
  await addColumns(s, "staff_users", [["parent_id", "INTEGER NOT NULL DEFAULT 0"]]);
  // one time: employees that already exist get the call and WhatsApp buttons (person 2026-12-22);
  // the developer can still switch them off per account afterwards
  if (!(await s.query(`SELECT 1 FROM content WHERE id = 'employee_contact_on'`)).length) {
    for (const u of await s.query(`SELECT id, perms FROM staff_users WHERE role = 'employee'`)) {
      let perms: unknown = [];
      try {
        perms = JSON.parse(String(u.perms));
      } catch {}
      const next = [...new Set([...(Array.isArray(perms) ? perms : []), "customers.call", "customers.whatsapp"])];
      await s.query(`UPDATE staff_users SET perms = ? WHERE id = ?`, [JSON.stringify(next), Number(u.id)]);
    }
    await s.query(`INSERT INTO content (id, data, updated_at) VALUES ('employee_contact_on', '1', ?) ON CONFLICT (id) DO NOTHING`, [new Date().toISOString()]);
  }
  // one time: employees that already exist can search the orders, settled ones too (person 2026-12-23)
  if (!(await s.query(`SELECT 1 FROM content WHERE id = 'employee_search_on'`)).length) {
    for (const u of await s.query(`SELECT id, perms FROM staff_users WHERE role = 'employee'`)) {
      let perms: unknown = [];
      try {
        perms = JSON.parse(String(u.perms));
      } catch {}
      const next = [...new Set([...(Array.isArray(perms) ? perms : []), "orders.search"])];
      await s.query(`UPDATE staff_users SET perms = ? WHERE id = ?`, [JSON.stringify(next), Number(u.id)]);
    }
    await s.query(`INSERT INTO content (id, data, updated_at) VALUES ('employee_search_on', '1', ?) ON CONFLICT (id) DO NOTHING`, [new Date().toISOString()]);
  }
  // «لم تكمل طلبك؟» (person 2026-12-23): the phone's notification address, when its cart last
  // changed, and when it was last reminded or placed an order
  await addColumns(s, "saved_carts", [
    ["endpoint", "TEXT NOT NULL DEFAULT ''"],
    ["cart_at", "TEXT NOT NULL DEFAULT ''"],
    ["settled_at", "TEXT NOT NULL DEFAULT ''"],
  ]);
  // «إرسال إشعار» full control (person 2026-12-18): seconds on screen, times per customer, delay, place
  await addColumns(s, "site_messages", [
    ["show_secs", "INTEGER NOT NULL DEFAULT 12"],
    ["max_views", "INTEGER NOT NULL DEFAULT 1"],
    ["delay_secs", "INTEGER NOT NULL DEFAULT 0"],
    ["place", "TEXT NOT NULL DEFAULT 'top'"],
  ]);
  await addColumns(s, "push_stats", [
    ["body", "TEXT NOT NULL DEFAULT ''"],
    ["url", "TEXT NOT NULL DEFAULT '/'"],
    ["ttl_hours", "INTEGER NOT NULL DEFAULT 24"],
    // where it went and what failed, so «0 من 0» is never a mystery (person 2026-12-18)
    ["cust_devices", "INTEGER NOT NULL DEFAULT -1"],
    ["admin_devices", "INTEGER NOT NULL DEFAULT -1"],
    ["failed", "INTEGER NOT NULL DEFAULT 0"],
    ["removed", "INTEGER NOT NULL DEFAULT 0"],
    ["note", "TEXT NOT NULL DEFAULT ''"],
  ]);
  await s.query(`CREATE INDEX IF NOT EXISTS idx_orders_track ON orders(track_token)`);
  await s.query(`CREATE INDEX IF NOT EXISTS idx_orders_short ON orders(short_code)`);
  await s.query(`CREATE INDEX IF NOT EXISTS idx_orders_driver ON orders(driver_id, status)`);
}

async function addColumns(s: Store, table: string, cols: string[][]) {
  if (s.kind === "postgres") {
    for (const [c, t] of cols) await s.query(`ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS ${c} ${t}`);
  } else {
    const have = await s.query(`PRAGMA table_info(${table})`);
    for (const [c, t] of cols) if (!have.some((x) => x.name === c)) await s.query(`ALTER TABLE ${table} ADD COLUMN ${c} ${t}`);
  }
}

export async function db(): Promise<Store> {
  if (!store) store = await makeStore();
  const s = store;
  if (!ready) {
    ready = migrate(s).catch((err) => {
      ready = null;
      store = null;
      throw err;
    });
  }
  await ready;
  return s;
}

/** For the admin: is the database reachable, and which one is it? */
export async function databaseStatus(): Promise<{ ok: boolean; kind?: string; source?: string; error?: string }> {
  const cfg = resolveDbConfig();
  if (cfg.kind === "none") return { ok: false, error: cfg.reason };
  try {
    await db();
    return { ok: true, kind: cfg.kind === "postgres" ? "Postgres" : cfg.url.startsWith("file:") ? "Local SQLite file" : "Turso / libSQL", source: cfg.source };
  } catch (err) {
    return { ok: false, kind: cfg.kind, source: cfg.source, error: String((err as Error)?.message ?? err).slice(0, 300) };
  }
}

function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; message?: string };
  return e?.code === "23505" || /UNIQUE|duplicate key/i.test(String(e?.message ?? ""));
}

/* ---------------------------- content ---------------------------------- */

export async function readContent(id: string): Promise<unknown> {
  const rows = await (await db()).query("SELECT data FROM content WHERE id = ?", [id]);
  if (!rows.length) return null;
  try {
    return JSON.parse(String(rows[0].data));
  } catch {
    return null;
  }
}

export async function writeContent(id: string, data: unknown) {
  await (await db()).query(
    `INSERT INTO content (id, data, updated_at) VALUES (?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
    [id, JSON.stringify(data), new Date().toISOString()],
  );
}

export async function getSettings(): Promise<StoreSettings> {
  return withDefaults(DEFAULT_SETTINGS, await readContent("settings"));
}
export async function saveSettings(s: StoreSettings) {
  await writeContent("settings", s);
}
export async function getOffers(): Promise<Offer[]> {
  const stored = await readContent("offers");
  return stored === null ? structuredClone(DEFAULT_OFFERS) : cleanOffers(stored);
}
export async function saveOffers(offers: Offer[]) {
  await writeContent("offers", cleanOffers(offers));
}
export async function getProduct(): Promise<ProductContent> {
  const p = withDefaults(DEFAULT_PRODUCT, await readContent("product"));
  return { ...p, images: cleanImages(p.images) };
}
export async function saveProduct(p: ProductContent) {
  await writeContent("product", p);
}
export async function getRack(): Promise<RackContent> {
  const r = withDefaults(DEFAULT_RACK, await readContent("rack"));
  return { ...r, images: cleanImages(r.images) };
}
export async function getShelf(): Promise<Shelf> {
  return cleanShelf(await readContent("shelf"));
}
export async function saveShelf(s: Shelf) {
  await writeContent("shelf", cleanShelf(s));
}
export async function saveRack(r: RackContent) {
  await writeContent("rack", r);
}
export async function getCustomProducts(): Promise<CustomProduct[]> {
  return withBuiltins(cleanCustomProducts(await readContent("products")));
}
export async function saveCustomProducts(list: CustomProduct[]) {
  await writeContent("products", cleanCustomProducts(list));
}

/* ------------------------------ media ---------------------------------- */

export async function saveMedia(id: string, mime: string, base64: string) {
  await (await db()).query("INSERT INTO media (id, mime, data, created_at) VALUES (?, ?, ?, ?)", [id, mime, base64, new Date().toISOString()]);
}
export async function getMedia(id: string): Promise<{ mime: string; data: Buffer } | null> {
  if (!MEDIA_ID.test(id)) return null;
  const rows = await (await db()).query("SELECT mime, data FROM media WHERE id = ?", [id]);
  if (!rows.length) return null;
  return { mime: String(rows[0].mime), data: Buffer.from(String(rows[0].data), "base64") };
}
export async function deleteMedia(ids: string[]) {
  const clean = ids.filter((x) => MEDIA_ID.test(x)).slice(0, 100);
  if (!clean.length) return;
  await (await db()).query(`DELETE FROM media WHERE id IN (${clean.map(() => "?").join(",")})`, clean);
}

/** «وضع الأعياد» (Admin → المزيد, developer only). */
export async function getSeason(): Promise<SeasonSetting> {
  return cleanSeason(await readContent("season"));
}
export async function saveSeason(s: SeasonSetting) {
  await writeContent("season", cleanSeason(s));
}

/** «عروض الأعياد» (Admin → العروض): Christmas and New Year prices. */
export async function getHolidays(): Promise<Holidays> {
  return cleanHolidays(await readContent("holidays"));
}
export async function saveHolidays(h: Holidays) {
  await writeContent("holidays", cleanHolidays(h));
}

/** Discounts that run for a while (Admin → العروض → «تخفيض سريع»). */
export async function getDiscounts(): Promise<Discounts> {
  return cleanDiscounts(await readContent("discounts"));
}
export async function saveDiscounts(d: Discounts) {
  await writeContent("discounts", cleanDiscounts(d));
}

/**
 * Every product at the price customers pay now. `graceMs` keeps a discount that has just ended,
 * so an order sent in the last minutes costs what the customer saw. `preview` shows a holiday's
 * prices as if it were on (the managers' own look before switching it on).
 */
export async function getStoreProducts(graceMs = 0, preview: HolidayKind | null = null) {
  const [product, rack, extras, sale, saved] = await Promise.all([getProduct(), getRack(), getCustomProducts(), getDiscounts(), getHolidays()]);
  const now = Date.now();
  const at = now - graceMs;
  const list = [{ key: "salad", price: product.price }, { key: "rack", price: rack.price }, ...extras.map((x) => ({ key: x.id, price: x.price }))];
  const holidays = preview ? previewHoliday(saved, preview, list, now) : saved;
  const [then, today] = [runningDiscounts(sale, holidays, at), runningDiscounts(sale, holidays, now)];
  // while one holiday hands over to the next, the customer pays the cheaper of the two
  const best = Object.fromEntries(
    list.map(({ key, price }) => {
      const [a, b] = [liveDiscount(then[key], price, at) && then[key], liveDiscount(today[key], price, now) && today[key]];
      return [key, a && b ? (b.price < a.price ? b : a) : (a ?? b ?? undefined)];
    }),
  );
  return {
    product: discounted(product, best.salad, at),
    rack: discounted(rack, best.rack, at),
    extras: extras.map((x) => discounted(x, best[x.id], at)),
    /** the holiday running now, and the products whose price is the holiday's */
    holiday: holidayNow(holidays, now),
    onHoliday: new Set(list.filter(({ key }) => best[key]?.holiday).map(({ key }) => key)),
  };
}

export async function getBundle(): Promise<BundleContent> {
  return cleanBundle(await readContent("bundle"));
}
export async function saveBundle(b: BundleContent) {
  await writeContent("bundle", b);
}

/* ----------------------------- orders ---------------------------------- */

export type Order = {
  id: number;
  ref: string;
  createdAt: string;
  customerName: string;
  phone: string;
  address: string;
  area: string;
  note: string;
  color: string;
  quantity: number;
  unitPriceCents: number;
  deliveryFeeCents: number;
  totalCents: number;
  currency: string;
  productName: string;
  status: OrderStatus;
  statusUpdatedAt: string;
  adminNote: string;
  /** the WhatsApp message sent at checkout ("" for orders from before it was saved) */
  waText: string;
  /** "unknown" = order from before this was tracked (or WhatsApp checkout off) */
  waStatus: "opened" | "not_opened" | "unknown";
  /** the admin's mark: did the WhatsApp message arrive? */
  waReceived: WaMark;
  /** the last call to confirm it: no answer or postponed, when to call again, and how many calls */
  callResult: "" | "no_answer" | "later";
  callAgainAt: string;
  callCount: number;
  /** secret part of the customer's tracking link ("" until first needed for old orders) */
  trackToken: string;
  /** assigned driver account (0 = none) */
  driverId: number;
  driverAcceptedAt: string;
  deliveryNote: string;
  failReason: string;
  paymentMethod: string;
  /** delivery company account (0 = none) */
  companyId: number;
  /** short tracking code (/t/<code>), "" for old orders until first needed */
  shortCode: string;
  /** when the supplier marked it ready for pickup ("" = not yet) */
  readyAt: string;
  /** «سلتي» orders: each product in the cart (empty for a single-product order) */
  cartItems: CartLine[];
};

/** One product line of a cart order. key = "salad:<color>", "rack" or "x:<id>". */
export type CartLine = { key: string; name: string; qty: number; color: string; /** shown price of one piece when ordered (missing on orders before 2026-12-08) */ priceCents?: number };

function parseCart(v: unknown): CartLine[] {
  if (!v) return [];
  try {
    const a = JSON.parse(String(v));
    return Array.isArray(a)
      ? a
          .filter((l) => l && typeof l.key === "string" && Number.isInteger(l.qty) && l.qty > 0)
          .map((l) => ({ key: String(l.key), name: String(l.name ?? ""), qty: Number(l.qty), color: String(l.color ?? ""), ...(Number.isInteger(l.priceCents) && l.priceCents >= 0 ? { priceCents: Number(l.priceCents) } : {}) }))
      : [];
  } catch {
    return [];
  }
}

function rowToOrder(r: Record<string, unknown>): Order {
  return {
    id: Number(r.id),
    ref: String(r.ref),
    createdAt: String(r.created_at),
    customerName: String(r.customer_name),
    phone: String(r.phone),
    address: String(r.address),
    area: String(r.area ?? ""),
    note: String(r.note ?? ""),
    color: String(r.color ?? ""),
    quantity: Number(r.quantity),
    unitPriceCents: Number(r.unit_price_cents),
    deliveryFeeCents: Number(r.delivery_fee_cents),
    totalCents: Number(r.total_cents),
    currency: String(r.currency),
    productName: String(r.product_name),
    status: String(r.status) as OrderStatus,
    statusUpdatedAt: String(r.status_updated_at),
    adminNote: String(r.admin_note ?? ""),
    waText: String(r.wa_text ?? ""),
    waStatus: r.wa_opened_at ? "opened" : Number(r.wa_track) === 1 ? "not_opened" : "unknown",
    waReceived: r.wa_received === "yes" || r.wa_received === "no" ? r.wa_received : "",
    callResult: r.call_result === "no_answer" || r.call_result === "later" ? r.call_result : "",
    callAgainAt: String(r.call_again_at ?? ""),
    callCount: Number(r.call_count ?? 0) || 0,
    trackToken: String(r.track_token ?? ""),
    driverId: Number(r.driver_id ?? 0) || 0,
    driverAcceptedAt: String(r.driver_accepted_at ?? ""),
    deliveryNote: String(r.delivery_note ?? ""),
    failReason: String(r.fail_reason ?? ""),
    paymentMethod: String(r.payment_method ?? "cod") || "cod",
    companyId: Number(r.company_id ?? 0) || 0,
    readyAt: String(r.ready_at ?? ""),
    shortCode: String(r.short_code ?? ""),
    cartItems: parseCart(r.cart_items),
  };
}

const REF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I

/** 9 characters from 32 → about 10^13 combinations; lookups are rate limited too. */
export function makeShortCode(): string {
  const bytes = randomBytes(9);
  let s = "";
  for (const b of bytes) s += REF_ALPHABET[b % REF_ALPHABET.length];
  return s;
}

function makeRef(): string {
  const bytes = randomBytes(6);
  let s = "";
  for (const b of bytes) s += REF_ALPHABET[b % REF_ALPHABET.length];
  return `PM-${s}`;
}

type ServerFields = "waReceived" | "callResult" | "callAgainAt" | "callCount" | "trackToken" | "driverId" | "driverAcceptedAt" | "deliveryNote" | "failReason" | "paymentMethod" | "companyId" | "readyAt" | "shortCode" | "cartItems";
export type NewOrder = Omit<Order, "id" | "ref" | "createdAt" | "status" | "statusUpdatedAt" | "adminNote" | "waText" | "waStatus" | ServerFields> & {
  waText?: string;
  /** WhatsApp checkout is on, so whether it opens is recorded */
  waTrack?: boolean;
  idempotencyKey: string;
  cartItems?: CartLine[];
  /** set when staff add the order from the admin */
  createdBy?: { name: string; role: string };
};

/**
 * Insert an order. If the same idempotency key was already used (double tap,
 * network retry) the existing order is returned instead of creating a duplicate.
 */
export async function createOrder(o: NewOrder): Promise<{ order: Order; duplicate: boolean }> {
  const c = await db();
  const existing = await c.query("SELECT * FROM orders WHERE idempotency_key = ?", [o.idempotencyKey]);
  if (existing.length) return { order: rowToOrder(existing[0]), duplicate: true };

  const now = new Date().toISOString();
  for (let attempt = 0; attempt < 5; attempt++) {
    const ref = makeRef();
    try {
      const rows = await c.query(
        `INSERT INTO orders (ref, idempotency_key, created_at, customer_name, phone, address, area, note, color,
                quantity, unit_price_cents, delivery_fee_cents, total_cents, currency, product_name, status, status_updated_at, wa_text, wa_track, track_token, short_code, cart_items)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, ?, ?, ?, ?, ?) RETURNING *`,
        [
          ref,
          o.idempotencyKey,
          now,
          o.customerName,
          o.phone,
          o.address,
          o.area,
          o.note,
          o.color,
          o.quantity,
          o.unitPriceCents,
          o.deliveryFeeCents,
          o.totalCents,
          o.currency,
          o.productName,
          now,
          o.waText ?? "",
          o.waTrack ? 1 : 0,
          randomBytes(24).toString("base64url"),
          makeShortCode(),
          o.cartItems?.length ? JSON.stringify(o.cartItems) : "",
        ],
      );
      const order = rowToOrder(rows[0]);
      await c.query(
        "INSERT INTO order_events (order_id, at, kind, status, actor_name, actor_role, public_text) VALUES (?, ?, 'created', 'new', ?, ?, ?)",
        [order.id, now, o.createdBy?.name ?? "", o.createdBy ? o.createdBy.role : "customer", "استلمنا طلبك وسنؤكده قريباً."],
      ).catch((e) => console.error("order event", e));
      return { order, duplicate: false };
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      const again = await c.query("SELECT * FROM orders WHERE idempotency_key = ?", [o.idempotencyKey]);
      if (again.length) return { order: rowToOrder(again[0]), duplicate: true };
      // ref collision: try another
    }
  }
  throw new Error("Could not allocate an order reference");
}

/** The customer's page opened WhatsApp with the order message. Ref + the form's key prove it is their order. */
export async function markWhatsappOpened(ref: string, key: string) {
  await (await db()).query("UPDATE orders SET wa_opened_at = ? WHERE ref = ? AND idempotency_key = ? AND wa_opened_at = ''", [
    new Date().toISOString(),
    ref,
    key,
  ]);
}

export async function countWhatsappNotOpened(): Promise<number> {
  const rows = await (await db()).query("SELECT COUNT(*) AS n FROM orders WHERE wa_track = 1 AND wa_opened_at = '' AND status NOT IN ('cancelled', 'delivered')");
  return Number(rows[0]?.n ?? 0);
}

type OrderFilter = {
  status?: OrderStatus | "all";
  q?: string;
  waMissing?: boolean;
  /** only orders the admin marked «وصلت» / «ما وصلت» */
  waReceived?: "yes" | "no";
  driverId?: number;
  companyId?: number;
  statuses?: OrderStatus[];
  /** leave out settled («ترحيل») orders, which have their own group */
  hideSettled?: boolean;
};

function orderWhere(opts: OrderFilter) {
  const where: string[] = [];
  const args: (string | number)[] = [];
  if (opts.driverId) {
    where.push("driver_id = ?");
    args.push(opts.driverId);
  }
  if (opts.companyId) {
    where.push("company_id = ?");
    args.push(opts.companyId);
  }
  if (opts.statuses?.length) {
    where.push(`status IN (${opts.statuses.map(() => "?").join(",")})`);
    args.push(...opts.statuses);
  }
  if (opts.hideSettled) where.push("status <> 'delivered'");
  if (opts.waMissing) where.push("wa_track = 1 AND wa_opened_at = ''");
  if (opts.waReceived) {
    where.push("wa_received = ?");
    args.push(opts.waReceived);
  }
  if (opts.status && opts.status !== "all") {
    where.push("status = ?");
    args.push(opts.status);
  } else if (opts.status === "all") {
    // "All" is the working list: cancelled orders only show under their own filter.
    where.push("status <> 'cancelled'");
  }
  const q = opts.q?.trim();
  if (q) {
    // a phone number is found however it is typed: spaces, dashes, +970 / +972 or Arabic digits
    const digits = /\p{L}/u.test(q) ? "" : cleanPhone(q).replace(/\D/g, "").replace(/^(00)?97[02]/, "").replace(/^0+/, "");
    const like = `%${q.replace(/[%_]/g, "")}%`;
    where.push("(ref LIKE ? OR customer_name LIKE ? OR phone LIKE ? OR area LIKE ? OR address LIKE ?)");
    args.push(like.toUpperCase(), like, digits.length >= 3 ? `%${digits}%` : like, like, like);
  }
  return { sql: where.length ? "WHERE " + where.join(" AND ") : "", args };
}

export async function listOrders(opts: OrderFilter & { limit?: number }) {
  const { sql: where, args } = orderWhere(opts);
  const sql = `SELECT * FROM orders ${where}
               ORDER BY created_at DESC LIMIT ?`;
  args.push(Math.max(Math.floor(opts.limit ?? 200), 1));
  const rows = await (await db()).query(sql, args);
  return rows.map(rowToOrder);
}

/** The admin's mark: the order's WhatsApp message arrived, did not arrive, or "" to clear it. */
export async function setWaReceived(orderId: number, mark: WaMark) {
  await (await db()).query("UPDATE orders SET wa_received = ? WHERE id = ?", [mark, orderId]);
}

/** «دورك الآن»: the customer did not answer, or asked to be called later. */
export async function setCallResult(orderId: number, result: "no_answer" | "later", againAt: string) {
  await (await db()).query("UPDATE orders SET call_result = ?, call_again_at = ?, call_count = call_count + 1 WHERE id = ?", [result, againAt, orderId]);
}

/** How many orders carry each mark, per status (same filters as the list, so numbers and list always agree). */
export async function waMarkCounts(opts: OrderFilter): Promise<{ status: string; mark: WaMark; n: number }[]> {
  const { sql, args } = orderWhere(opts);
  const rows = await (await db()).query(`SELECT status, wa_received, COUNT(*) AS n FROM orders ${sql} GROUP BY status, wa_received`, args);
  return rows.map((r) => ({
    status: String(r.status),
    mark: r.wa_received === "yes" || r.wa_received === "no" ? r.wa_received : "",
    n: Number(r.n),
  }));
}

/** Totals over ALL orders (no row limit), for the admin summary cards. */
export async function orderStats(sinceIso: string) {
  const c = await db();
  const rows = await c.query(`SELECT status, COUNT(*) AS n, COALESCE(SUM(total_cents), 0) AS cents FROM orders GROUP BY status`);
  const counts: Record<string, number> = {};
  const cents: Record<string, number> = {};
  let total = 0;
  for (const r of rows) {
    counts[String(r.status)] = Number(r.n);
    cents[String(r.status)] = Number(r.cents);
    total += Number(r.n);
  }
  // Recent orders (last ~2 days) so the page can count "today" in shop time.
  const recent = await c.query("SELECT created_at FROM orders WHERE created_at >= ?", [sinceIso]);
  return { counts, cents, total, recentCreated: recent.map((r) => String(r.created_at)) };
}

export async function getOrder(id: number): Promise<Order | null> {
  const rows = await (await db()).query("SELECT * FROM orders WHERE id = ?", [id]);
  return rows.length ? rowToOrder(rows[0]) : null;
}

export async function deleteOrders(ids: number[]) {
  const clean = ids.filter((n) => Number.isInteger(n) && n > 0).slice(0, 100);
  if (!clean.length) return;
  const c = await db();
  const marks = clean.map(() => "?").join(",");
  await c.query(`DELETE FROM orders WHERE id IN (${marks})`, clean);
  // the phone stays on the store's notifications list for offers (person 2026-12-18: «0 من 0» after cleaning orders)
  await c.query(`INSERT INTO visitor_push (endpoint, data, created_at) SELECT endpoint, data, created_at FROM customer_push_subs WHERE order_id IN (${marks}) ON CONFLICT (endpoint) DO NOTHING`, clean);
  await c.query(`DELETE FROM customer_push_subs WHERE order_id IN (${marks})`, clean);
  await c.query(`DELETE FROM order_push WHERE order_id IN (${marks})`, clean);
}

/** Developer only: wipe every order with its timeline and customer push links. Returns how many orders were removed. */
export async function deleteAllOrders(): Promise<number> {
  const c = await db();
  const n = await c.query("SELECT COUNT(*) AS n FROM orders");
  await c.query("DELETE FROM order_events");
  // the phone stays on the store's notifications list for offers (person 2026-12-18: «0 من 0» after cleaning orders)
  await c.query(`INSERT INTO visitor_push (endpoint, data, created_at) SELECT endpoint, data, created_at FROM customer_push_subs WHERE 1 = 1 ON CONFLICT (endpoint) DO NOTHING`);
  await c.query("DELETE FROM customer_push_subs");
  await c.query("DELETE FROM order_push");
  await c.query("DELETE FROM orders");
  return Number(n[0]?.n ?? 0);
}

/** How many orders were created before the given ISO time. */
export async function countOrdersBefore(iso: string): Promise<number> {
  const r = await (await db()).query("SELECT COUNT(*) AS n FROM orders WHERE created_at < ?", [iso]);
  return Number(r[0]?.n ?? 0);
}

/** Developer only: delete orders created before the given ISO time (with their timeline and push links). */
export async function deleteOrdersBefore(iso: string): Promise<number> {
  const c = await db();
  const n = await countOrdersBefore(iso);
  await c.query("DELETE FROM order_events WHERE order_id IN (SELECT id FROM orders WHERE created_at < ?)", [iso]);
  // the phone stays on the store's notifications list for offers (person 2026-12-18: «0 من 0» after cleaning orders)
  await c.query(`INSERT INTO visitor_push (endpoint, data, created_at) SELECT endpoint, data, created_at FROM customer_push_subs WHERE order_id IN (SELECT id FROM orders WHERE created_at < ?) ON CONFLICT (endpoint) DO NOTHING`, [iso]);
  await c.query("DELETE FROM customer_push_subs WHERE order_id IN (SELECT id FROM orders WHERE created_at < ?)", [iso]);
  await c.query("DELETE FROM order_push WHERE order_id IN (SELECT id FROM orders WHERE created_at < ?)", [iso]);
  await c.query("DELETE FROM orders WHERE created_at < ?", [iso]);
  return n;
}

/* --------------------------- admin sessions ---------------------------- */
// Each login gets a random id stored here, so logging out (or "sign out everywhere")
// really ends the session on the server, not just in the browser.

export async function createAdminSession(id: string, expiresAt: number, agent: string, userId = "") {
  const c = await db();
  const now = Date.now();
  await c.query("DELETE FROM admin_sessions WHERE expires_at < ?", [now]);
  await c.query("INSERT INTO admin_sessions (id, created_at, expires_at, last_seen, agent, user_id) VALUES (?, ?, ?, ?, ?, ?)", [
    id,
    now,
    expiresAt,
    now,
    agent.slice(0, 160),
    userId,
  ]);
}

/** The account of a live session ("" = main developer login), or null when it ended. */
export async function adminSessionUser(id: string): Promise<string | null> {
  const c = await db();
  const now = Date.now();
  const rows = await c.query("SELECT last_seen, user_id FROM admin_sessions WHERE id = ? AND expires_at > ?", [id, now]);
  if (!rows.length) return null;
  // remember activity at most once a minute
  if (now - Number(rows[0].last_seen) > 60_000) await c.query("UPDATE admin_sessions SET last_seen = ? WHERE id = ?", [now, id]);
  return String(rows[0].user_id ?? "");
}

export async function deleteUserSessions(userId: string) {
  await (await db()).query("DELETE FROM admin_sessions WHERE user_id = ?", [userId]);
}

export async function deleteAdminSession(id: string) {
  await (await db()).query("DELETE FROM admin_sessions WHERE id = ?", [id]);
}

export async function deleteAllAdminSessions() {
  await (await db()).query("DELETE FROM admin_sessions");
}

export async function countAdminSessions(): Promise<number> {
  const rows = await (await db()).query("SELECT COUNT(*) AS n FROM admin_sessions WHERE expires_at > ?", [Date.now()]);
  return Number(rows[0]?.n ?? 0);
}

/* --------------------------- login throttle ---------------------------- */

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 8; // per visitor
const MAX_GLOBAL_FAILURES = 40; // from everyone together, against spread-out guessing

export async function tooManyLoginFailures(key: string): Promise<boolean> {
  const c = await db();
  const since = Date.now() - WINDOW_MS;
  await c.query("DELETE FROM login_attempts WHERE attempted_at < ?", [since]);
  const mine = await c.query("SELECT COUNT(*) AS n FROM login_attempts WHERE attempt_key = ? AND attempted_at >= ?", [key, since]);
  if (Number(mine[0]?.n ?? 0) >= MAX_FAILURES) return true;
  const all = await c.query("SELECT COUNT(*) AS n FROM login_attempts WHERE attempted_at >= ?", [since]);
  return Number(all[0]?.n ?? 0) >= MAX_GLOBAL_FAILURES;
}

export async function recordLoginFailure(key: string) {
  await (await db()).query("INSERT INTO login_attempts (attempt_key, attempted_at) VALUES (?, ?)", [key, Date.now()]);
}

export async function clearLoginFailures(key: string) {
  await (await db()).query("DELETE FROM login_attempts WHERE attempt_key = ?", [key]);
}

/* ------------------------ admin notifications -------------------------- */

/** Orders newer than the given id, oldest first (for the admin's live new-order alerts). */
export async function ordersAfter(id: number, limit = 20): Promise<Order[]> {
  const rows = await (await db()).query("SELECT * FROM orders WHERE id > ? ORDER BY id ASC LIMIT ?", [id, limit]);
  return rows.map(rowToOrder);
}

export async function latestOrderId(): Promise<number> {
  const rows = await (await db()).query("SELECT MAX(id) AS m FROM orders");
  return Number(rows[0]?.m ?? 0) || 0;
}

/** Web Push keys are created once and kept in the database, so no extra environment variables are needed. */
export async function getVapidKeys(create: () => { publicKey: string; privateKey: string }) {
  const existing = (await readContent("vapid")) as { publicKey?: string; privateKey?: string } | null;
  if (existing?.publicKey && existing?.privateKey) return existing as { publicKey: string; privateKey: string };
  const keys = create();
  await (await db()).query(
    `INSERT INTO content (id, data, updated_at) VALUES ('vapid', ?, ?) ON CONFLICT (id) DO NOTHING`,
    [JSON.stringify(keys), new Date().toISOString()],
  );
  return (await readContent("vapid")) as { publicKey: string; privateKey: string };
}

/** Turn admin notifications on for ONE account on this phone (other accounts on the same phone are untouched). */
export async function savePushSub(endpoint: string, data: string, userId = "") {
  await (await db()).query(
    `INSERT INTO staff_push (endpoint, user_id, data, created_at) VALUES (?, ?, ?, ?)
     ON CONFLICT (endpoint, user_id) DO UPDATE SET data = excluded.data`,
    [endpoint, userId, data, new Date().toISOString()],
  );
}

/** Turn them off for one account on this phone. */
export async function deletePushSubFor(endpoint: string, userId: string) {
  await (await db()).query("DELETE FROM staff_push WHERE endpoint = ? AND user_id = ?", [endpoint, userId]);
}

/** The phone itself is gone (unsubscribed): forget it for every account. */
export async function deletePushSub(endpoint: string) {
  await (await db()).query("DELETE FROM staff_push WHERE endpoint = ?", [endpoint]);
}

export async function hasPushSub(endpoint: string, userId: string): Promise<boolean> {
  const rows = await (await db()).query("SELECT 1 FROM staff_push WHERE endpoint = ? AND user_id = ?", [endpoint, userId]);
  return rows.length > 0;
}

export async function listPushSubs(): Promise<{ endpoint: string; data: string; userId: string }[]> {
  const rows = await (await db()).query("SELECT endpoint, data, user_id FROM staff_push");
  return rows.map((r) => ({ endpoint: String(r.endpoint), data: String(r.data), userId: String(r.user_id ?? "") }));
}

// ---- live visitors -------------------------------------------------------

// "On the site now" = had the site open in the last 5 minutes (same idea as Vercel's "Online").
const PRESENCE_WINDOW_MS = 5 * 60_000;
// "On the checkout" is stricter: the checkout was open at the last heartbeat (beats every 25s).
const CHECKOUT_WINDOW_MS = 90_000;

/** A store visitor's heartbeat. Old rows are swept now and then so the table stays tiny. */
export async function touchPresence(id: string, path: string) {
  const c = await db();
  const now = Date.now();
  await c.query(
    `INSERT INTO presence (id, last_seen, path) VALUES (?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET last_seen = excluded.last_seen, path = excluded.path`,
    [id, now, path],
  );
  if (Math.random() < 0.1) await c.query("DELETE FROM presence WHERE last_seen < ?", [now - 10 * 60_000]);
}

export async function leavePresence(id: string) {
  await (await db()).query("DELETE FROM presence WHERE id = ?", [id]);
}

export async function countLiveVisitors(): Promise<{ total: number; ordering: number }> {
  const now = Date.now();
  const rows = await (await db()).query(
    `SELECT COUNT(*) AS total,
            SUM(CASE WHEN path = 'order' AND last_seen >= ? THEN 1 ELSE 0 END) AS ordering
       FROM presence WHERE last_seen >= ?`,
    [now - CHECKOUT_WINDOW_MS, now - PRESENCE_WINDOW_MS],
  );
  const r = rows[0] ?? {};
  return { total: Number(r.total) || 0, ordering: Number(r.ordering) || 0 };
}
