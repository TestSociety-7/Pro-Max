import type { Metadata, Viewport } from "next";
import "@fontsource-variable/alexandria";
import { ICON_METADATA } from "@/lib/pwa";
import "./admin.css";
import "./products.css";
import "./customers.css";
import "./work.css";
import "./ui.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "لوحة التحكم | برو ماكس",
  robots: { index: false, follow: false },
  icons: ICON_METADATA,
  appleWebApp: { capable: true, title: "إدارة برو ماكس", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#0f0b09",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

// Opening the panel: hide it before it is drawn when the greeting is about to show (Welcome.tsx).
const HELLO_BOOT = `try{if(!sessionStorage.getItem("pm_admin_hello")&&localStorage.getItem("pm_admin_home")===location.pathname)document.documentElement.setAttribute("data-hello","wait")}catch(e){}`;

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <link rel="manifest" href="/admin/manifest.webmanifest" crossOrigin="use-credentials" />
        <script dangerouslySetInnerHTML={{ __html: HELLO_BOOT }} />
      </head>
      <body className="admin">{children}</body>
    </html>
  );
}
