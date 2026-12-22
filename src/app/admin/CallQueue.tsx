"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { callResult } from "./staff-actions";
import { IcCheck, IcClock, IcX } from "./icons";

const LATER = [
  [30, "نصف ساعة"],
  [60, "ساعة"],
  [180, "3 ساعات"],
] as const;

/** The three answers of a call; the next order comes up by itself. */
export function CallAnswer({ id }: { id: number }) {
  const router = useRouter();
  const [later, setLater] = useState(false);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const send = (result: "confirm" | "no_answer" | "later", minutes?: number) =>
    start(async () => {
      const r = await callResult(id, result, minutes).catch(() => ({ ok: false, message: "لا يوجد اتصال. حاول مرة أخرى." }));
      if (!r.ok) return setError(r.message);
      try {
        sessionStorage.setItem("pm_call", r.message);
      } catch {}
      router.refresh();
    });
  return (
    <div className="cq-answer" aria-busy={busy} data-logged>
      <button type="button" className="cq-yes" disabled={busy} onClick={() => send("confirm")}>
        <IcCheck /> أكّد الطلب
      </button>
      <button type="button" disabled={busy} onClick={() => send("no_answer")}>
        <IcX /> ما ردّ
      </button>
      <button type="button" disabled={busy} aria-expanded={later} onClick={() => setLater((x) => !x)}>
        <IcClock /> أجّل
      </button>
      {later && (
        <div className="cq-later" role="group" aria-label="متى نتصل به؟">
          {LATER.map(([m, label]) => (
            <button key={m} type="button" disabled={busy} onClick={() => send("later", m)}>
              بعد {label}
            </button>
          ))}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

/** What happened to the order before this one, and a new look when a postponed order is due. */
export function QueueNote({ at, dueAt }: { /** changes with every answer */ at: string; dueAt: string }) {
  const router = useRouter();
  const [text, setText] = useState("");
  useEffect(() => {
    try {
      const v = sessionStorage.getItem("pm_call");
      sessionStorage.removeItem("pm_call");
      if (v) setText(v);
    } catch {}
    const id = setTimeout(() => setText(""), 5000);
    return () => clearTimeout(id);
  }, [at]);
  useEffect(() => {
    if (!dueAt) return;
    const id = setTimeout(() => router.refresh(), Math.max(1000, Date.parse(dueAt) - Date.now() + 1000));
    return () => clearTimeout(id);
  }, [dueAt, router]);
  return text ? (
    <p className="cq-note" role="status">
      {text}
    </p>
  ) : null;
}
