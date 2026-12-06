"use client";

import { logContact } from "./staff-actions";

/** A call / WhatsApp link that also notes in the audit log who contacted the customer. */
export function ContactLink({
  orderId,
  how,
  href,
  external = false,
  className,
  children,
}: {
  orderId: number;
  how: "call" | "whatsapp";
  href: string;
  external?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <a
      href={href}
      className={className}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      onClick={() => {
        logContact(orderId, how).catch(() => {});
      }}
    >
      {children}
    </a>
  );
}
