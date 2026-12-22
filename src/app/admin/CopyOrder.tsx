"use client";

import { useState } from "react";
import { copyText } from "@/lib/copy";
import { IcCheck, IcCopy } from "./icons";

/** Copies the order's WhatsApp message (the exact same text the customer sends). */
export function CopyOrder({ text: raw, compact = false, label = "نسخ الطلب", absolute = false }: { text: string; compact?: boolean; label?: string; absolute?: boolean }) {
  const [done, setDone] = useState(false);
  const onClick = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    // a site path (e.g. the tracking link) is copied as a full address
    const text = absolute ? window.location.origin + raw : raw;
    if (await copyText(text)) {
      setDone(true);
      if (navigator.vibrate) navigator.vibrate(12);
      setTimeout(() => setDone(false), 1800);
    } else {
      window.prompt("انسخ الطلب", text);
    }
  };
  if (compact) {
    return (
      <button type="button" className={`o-copy${done ? " is-done" : ""}`} onClick={onClick} aria-label={done ? "تم النسخ" : label} title={label}>
        {done ? <IcCheck /> : <IcCopy />} <span>{done ? "تم" : "نسخ"}</span>
      </button>
    );
  }
  return (
    <button type="button" className={`a-btn a-btn-copy${done ? " is-done" : ""}`} onClick={onClick}>
      {done ? <IcCheck /> : <IcCopy />} {done ? "تم النسخ" : label}
    </button>
  );
}
