import type { StoreSettings } from "@/lib/content";

/** The three texts of the policies page, written in Admin → الإعدادات. An empty one is not shown. */
export const policyParts = (s: StoreSettings) =>
  [
    { id: "delivery", title: "التوصيل", text: s.policyDelivery.trim() },
    { id: "returns", title: "الإرجاع والاستبدال", text: s.returnsPolicy.trim() },
    { id: "warranty", title: "الكفالة", text: s.policyWarranty.trim() },
    { id: "privacy", title: "الخصوصية", text: s.policyPrivacy.trim() },
  ].filter((p) => p.text);
export const hasPolicies = (s: StoreSettings) => policyParts(s).length > 0;
