import { customerWhatsappText } from "@/lib/content";
import { whatsappDigits } from "@/lib/validation";
import { IcWhatsApp } from "./icons";

/** Opens the customer's chat with all the order's details already written; staff only tap send. */
export function SendDetails({ order, className }: { order: { id: number; ref: string; name: string; phone: string; waText: string }; className: string }) {
  const phone = whatsappDigits(order.phone);
  if (!phone) return null;
  // api.whatsapp.com, not wa.me: wa.me breaks the icons in the text
  const href = `https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(customerWhatsappText({ ref: order.ref, customerName: order.name }, order.waText))}`;
  return (
    <ContactLink orderId={order.id} href={href} external className={className}>
      <IcWhatsApp />
      <span className="sd-text">
        إرسال التفاصيل <small>على واتساب الزبون</small>
      </span>
    </ContactLink>
  );
}

/** A call / WhatsApp link to an order's customer. ActivityLog notes in the audit log who contacted whom. */
export function ContactLink({
  orderId,
  href,
  external = false,
  className,
  label,
  children,
}: {
  orderId: number;
  href: string;
  external?: boolean;
  className?: string;
  label?: string;
  children: React.ReactNode;
}) {
  return (
    <a
      href={href}
      className={className}
      data-order={orderId}
      aria-label={label}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    >
      {children}
    </a>
  );
}
