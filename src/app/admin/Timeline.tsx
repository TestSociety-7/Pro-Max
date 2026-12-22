import { STATUS_FLOW, STATUS_LABEL, flowStep, type OrderStatus } from "@/lib/content";

/** The steps of an order, up to where it is now. */
export function Timeline({ status }: { status: OrderStatus }) {
  if (status === "cancelled") return null;
  const step = flowStep(status);
  const side = status === "delayed" || status === "failed";
  return (
    <ol className="timeline" aria-label="مراحل الطلب">
      {STATUS_FLOW.map((s, i) => (
        <li key={s} className={i <= step ? "done" : ""} aria-current={i === step ? "step" : undefined}>
          <span className="tl-dot" aria-hidden />
          {STATUS_LABEL[side && i === step ? status : s]}
        </li>
      ))}
    </ol>
  );
}
