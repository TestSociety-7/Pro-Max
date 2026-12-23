"use client";

export default function PanelError() {
  return (
    <div className="empty">
      <h2>تعذر فتح الصفحة</h2>
      <p>تأكد من الإنترنت وحاول مرة أخرى. لم يضِع أي شيء محفوظ.</p>
      <button type="button" className="a-btn a-btn-primary" onClick={() => location.reload()}>
        حاول مرة أخرى
      </button>
    </div>
  );
}
