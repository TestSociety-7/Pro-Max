import type { Metadata, Viewport } from "next";
import "@fontsource-variable/alexandria"; // self-hosted, no runtime call to Google
import { getProduct, getSettings } from "@/lib/db";
import { ICON_METADATA } from "@/lib/pwa";
import { SITE_URL } from "@/lib/site";
import { Analytics } from "@vercel/analytics/next";
import { Presence } from "./Presence";
import { EntryNotifyAsk } from "./CustomerApp";
import { InstallGuide } from "./install";
import "./store.css";
import "./shop.css";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  try {
    const [s, p] = await Promise.all([getSettings(), getProduct()]);
    const title = `${p.headline} | ${s.storeName}`;
    const description = [p.subheadline, "الدفع عند الاستلام."].filter(Boolean).join(" ");
    return {
      metadataBase: new URL(SITE_URL),
      alternates: { canonical: "/" },
      title,
      description,
      openGraph: { title, description, images: ["/og.jpg"], locale: "ar" },
      icons: ICON_METADATA,
      appleWebApp: { capable: true, title: s.storeName, statusBarStyle: "black-translucent" },
    };
  } catch {
    return { title: "Pro Max", icons: ICON_METADATA };
  }
}

const IMG_RETRY = `(function(){function r(i){if(i.dataset.r)return;var s=i.currentSrc||i.src;if(!s)return;i.dataset.r="1";setTimeout(function(){i.removeAttribute("srcset");i.src=s+(s.indexOf("?")<0?"?":"&")+"r=1"},600)}addEventListener("error",function(e){var t=e.target;if(t&&t.tagName==="IMG")r(t)},true);addEventListener("load",function(){document.querySelectorAll("img").forEach(function(i){if(i.complete&&!i.naturalWidth&&(i.currentSrc||i.src))r(i)})})})();`;

// Splash on the first customer visit and the first launch from the home-screen icon; ?splash=1 forces it.
// direction of page-to-page slides (back = the other way).
// Android's one-tap install offer can come before the page wakes up: it is kept for install.tsx.
const APP_BOOT = `addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__pmInstall=e;dispatchEvent(new Event("promax:install-ready"))});(function(){try{var d=document.documentElement,s=matchMedia("(display-mode: standalone)").matches||navigator.standalone===true,first=!localStorage.getItem("pm_splash_seen"),launch=s&&!sessionStorage.getItem("pm_splash"),force=/[?&]splash=1/.test(location.search);if(first||launch||force){d.classList.add("pm-splash");localStorage.setItem("pm_splash_seen","1");sessionStorage.setItem("pm_splash","1");setTimeout(function(){d.classList.remove("pm-splash")},2200)}addEventListener("pagereveal",function(e){var a=window.navigation&&navigation.activation;d.dataset.nav=a&&a.navigationType==="traverse"?"back":"fwd"})}catch(e){}})();`;

export const viewport: Viewport = {
  themeColor: "#060505",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

export default function StoreLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <link rel="manifest" href="/manifest.webmanifest" crossOrigin="use-credentials" />
        {/* If a photo fails to load (weak mobile signal), try it once more instead of leaving a broken "?" icon. */}
        <script dangerouslySetInnerHTML={{ __html: IMG_RETRY }} />
        <script dangerouslySetInnerHTML={{ __html: APP_BOOT }} />
      </head>
      <body className="store">
        <div id="pm-splash" aria-hidden="true">
          <span className="sp-glow" />
          <span className="sp-mark">P</span>
          <span className="sp-name">برو <span className="wm-max">ماكس</span></span>
          <span className="sp-line">
            <i />
          </span>
        </div>
        {children}
        <Presence />
        <EntryNotifyAsk />
        <InstallGuide />
        {process.env.VERCEL ? <Analytics /> : null}
      </body>
    </html>
  );
}
