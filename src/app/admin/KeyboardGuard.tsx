"use client";

import { useEffect } from "react";

/**
 * iPhone: while the keyboard is open, a bar fixed to the bottom jumps up and floats over the
 * form (person 2026-12-17). Hide the bottom bar while typing; it comes back in place after.
 */
export function KeyboardGuard() {
  useEffect(() => {
    const root = document.documentElement;
    const typing = (el: EventTarget | null) =>
      el instanceof HTMLTextAreaElement ||
      (el instanceof HTMLInputElement && !["checkbox", "radio", "button", "submit", "range", "color", "file"].includes(el.type)) ||
      (el instanceof HTMLElement && el.isContentEditable);
    let t = 0;
    const onIn = (e: FocusEvent) => {
      if (!typing(e.target)) return;
      clearTimeout(t);
      root.dataset.kb = "1";
    };
    const onOut = () => {
      clearTimeout(t);
      // moving from one field to the next keeps it hidden; leaving the form brings it back
      t = window.setTimeout(() => {
        if (!typing(document.activeElement)) delete root.dataset.kb;
      }, 150);
    };
    document.addEventListener("focusin", onIn);
    document.addEventListener("focusout", onOut);
    return () => {
      clearTimeout(t);
      document.removeEventListener("focusin", onIn);
      document.removeEventListener("focusout", onOut);
      delete root.dataset.kb;
    };
  }, []);
  return null;
}
