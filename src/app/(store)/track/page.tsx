import type { Metadata } from "next";
import { LookupForm, SavedOrders } from "./TrackLookup";
import { InstallCard } from "../CustomerApp";

export const metadata: Metadata = { title: "طلباتي", robots: { index: false } };

export default function TrackLookupPage() {
  return (
    <main className="track-page">
      <a href="/" className="track-brand" aria-label="العودة للمتجر">
        <span className="track-logo">PRO MAX</span>
      </a>
      <SavedOrders />
      <section className="track-card">
        <p className="track-eyebrow">بدون حساب وبدون كلمة مرور</p>
        <h2>ابحث عن طلب</h2>
        <p className="track-muted">اكتب رقم الطلب (مثل PM-ABC234) ورقم الهاتف الذي طلبت به.</p>
        <LookupForm />
      </section>
      <InstallCard />
      <a href="/" className="btn btn-ghost track-back">
        العودة للمتجر
      </a>
    </main>
  );
}
