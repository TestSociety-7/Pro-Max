import { getSettings } from "@/lib/db";
import { getI18n } from "@/lib/i18n/server";
import { APP_ICONS, manifestResponse } from "@/lib/pwa";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  // the order tracking page asks for its own start page, so the home-screen icon opens that order
  const start = new URL(req.url).searchParams.get("start") ?? "";
  const startUrl = /^\/track\/[A-Za-z0-9_-]{32}$/.test(start) ? start : "/";
  const { t, lang, dir } = await getI18n();
  let name = "برو ماكس";
  try {
    name = (await getSettings()).storeName || name;
  } catch {
    // database not connected yet: keep the default name
  }
  return manifestResponse({
    id: "/",
    name: t(name),
    short_name: t(name).slice(0, 12),
    lang,
    dir,
    start_url: startUrl,
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#060505",
    theme_color: "#060505",
    icons: APP_ICONS,
  });
}
