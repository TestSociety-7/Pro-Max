import type { Metadata, Viewport } from "next";
import "@fontsource-variable/alexandria"; // self-hosted, no runtime call to Google
import { getProduct, getSettings } from "@/lib/db";
import { ICON_METADATA } from "@/lib/pwa";
import { SITE_URL } from "@/lib/site";
import { Analytics } from "@vercel/analytics/next";
import { Presence } from "./Presence";
import "./store.css";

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

export const viewport: Viewport = {
  themeColor: "#060505",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

export default function StoreLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <head>
        <link rel="manifest" href="/manifest.webmanifest" crossOrigin="use-credentials" />
        {/* If a photo fails to load (weak mobile signal), try it once more instead of leaving a broken "?" icon. */}
        <script dangerouslySetInnerHTML={{ __html: IMG_RETRY }} />
      </head>
      <body className="store">
        {children}
        <Presence />
        {process.env.VERCEL ? <Analytics /> : null}
      </body>
    </html>
  );
}
