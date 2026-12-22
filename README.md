# Pro Max store

A cash-on-delivery store for many products, in Arabic, Hebrew and English, with a control panel in Arabic.

- **Store** (`/`): big banner, offers, categories, one wide promo banner, all products (search, filters, price), product pages, cart, checkout, order tracking (`/track`), policies (`/policies`).
- **Control panel** (`/admin`): orders, customers, products, offers, translations, accounts, reports, notifications, settings. What each account may do is in `src/lib/roles.ts` and is checked on the server.

Stack: Next.js (App Router, server actions), React, libSQL (local file, or Turso) or Postgres (Neon), plain CSS.

## Run locally

```bash
npm install
cp .env.example .env.local
npm run hash-password      # prints ADMIN_PASSWORD_HASH=scrypt:...  → paste into .env.local
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"   # SESSION_SECRET
npm run dev                # http://localhost:3000 and /admin
```

The local database is created at `data/promax.db`.

## Environment variables

| Name | What it is |
| --- | --- |
| `ADMIN_PASSWORD_HASH` | Output of `npm run hash-password` for the main login. Changing it signs that login out everywhere. |
| `SESSION_SECRET` | Random text, 32+ characters. |
| Database | Set by Vercel when Neon or Turso is connected (`DATABASE_URL`, `POSTGRES_URL`, `TURSO_DATABASE_URL`…). |
| `SITE_URL` | Optional. The public address; default in `src/lib/site.ts`. |

Vercel builds only `main` (live) and `preview`. The preview uses the live database.

## Where things are

```
src/app/(store)/            the store: page, product page, catalog, cart, order form and its server action
  look.css                  colours and the main pieces; store.css and shop.css hold the rest
src/app/admin/              the control panel
src/app/api/                push, tracking, presence
src/lib/content.ts          product, offer and settings shapes, prices, order statuses
src/lib/db.ts, ops.ts       database
src/lib/auth.ts, roles.ts   sign-in and permissions
src/lib/i18n/               the three languages (below)
public/cutout/              removes a photo's background on the admin's own device
```

## Languages

Every text is written once in Arabic, and the Arabic is its key: `t("اطلب الآن")`. Hebrew and English are in `src/lib/i18n/dict.ts`. What the admin writes (names, descriptions) is translated in the panel, under «الترجمة», and wins over the file. A text without a translation is shown in Arabic. The WhatsApp order message is always Arabic.

## Rules to keep

- Prices and totals are computed on the server; nothing the browser sends about money is trusted.
- The WhatsApp order message has a fixed format (`whatsappOrderLines`).
- Orders are not deleted, except by the developer account.
- Smooth on phones comes before effects.
