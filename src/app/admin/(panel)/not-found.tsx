import Link from "next/link";

export default function NotFound() {
  return (
    <div className="empty">
      <h2>الصفحة غير موجودة</h2>
      <p>ربما الرابط قديم، أو الطلب لم يعد ضمن طلباتك.</p>
      <Link href="/admin" className="a-btn a-btn-primary">
        العودة للرئيسية
      </Link>
    </div>
  );
}
