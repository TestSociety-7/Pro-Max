import { notFound } from "next/navigation";

/** Any address the store does not have: not-found.tsx answers in the store's own look. */
export default function Missing(): never {
  notFound();
}
