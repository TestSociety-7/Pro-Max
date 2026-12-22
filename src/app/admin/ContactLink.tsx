/** A call / WhatsApp link to an order's customer. ActivityLog notes in the audit log who contacted whom. */
export function ContactLink({
  orderId,
  href,
  external = false,
  className,
  children,
}: {
  orderId: number;
  href: string;
  external?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <a
      href={href}
      className={className}
      data-order={orderId}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    >
      {children}
    </a>
  );
}
