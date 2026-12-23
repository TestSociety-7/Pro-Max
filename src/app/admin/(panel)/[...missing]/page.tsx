import { notFound } from "next/navigation";

/** Any address the panel does not have: not-found.tsx answers inside the panel. */
export default function Missing(): never {
  notFound();
}
