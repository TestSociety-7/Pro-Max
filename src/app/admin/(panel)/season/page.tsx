import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { getSeason } from "@/lib/db";
import { seasonNow } from "@/lib/season";
import { SeasonBoard } from "../../SeasonBoard";

/** Developer only (person 2026-12-23): Christmas and New Year in the store. */
export default async function SeasonPage() {
  const me = await requireStaff();
  if (me.role !== "developer") redirect("/admin");
  const s = await getSeason();
  // a look that has ended by itself counts as off
  return <SeasonBoard initial={seasonNow(s) ? s : { ...s, mode: "off" }} />;
}
