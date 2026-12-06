import { requireStaff } from "@/lib/auth";
import { homeFor } from "@/lib/roles";
import { redirect } from "next/navigation";

export default async function NoAccessPage() {
  const me = await requireStaff();
  if (me.perms.includes("orders.view")) redirect(homeFor(me.role));
  return (
    <div className="soft-card">
      <h1>مرحباً {me.name}</h1>
      <p>لا توجد صلاحيات مفعّلة لحسابك بعد. اطلب من المالك تفعيل الصلاحيات التي تحتاجها.</p>
    </div>
  );
}
