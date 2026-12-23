"use server";
// «وضع الأعياد» (person 2026-12-23): only the developer dresses the store for a holiday.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { actorOf, requireStaff } from "@/lib/auth";
import { getSeason, saveSeason as store } from "@/lib/db";
import { audit } from "@/lib/ops";
import { cleanSeason, seasonEnd, type SeasonSetting } from "@/lib/season";

const NAME = { off: "بدون زينة", christmas: "كريسماس", newyear: "رأس السنة", auto: "تلقائي" };

export async function saveSeason(change: Partial<Pick<SeasonSetting, "mode" | "motion">>): Promise<{ ok: boolean; saved?: SeasonSetting }> {
  const me = await requireStaff();
  if (me.role !== "developer") redirect("/admin");
  try {
    const now = await getSeason();
    const next = cleanSeason({ ...now, ...(change && typeof change === "object" ? { mode: change.mode ?? now.mode, motion: change.motion ?? now.motion } : {}) });
    // choosing a look starts it again until its own end
    if (change.mode) next.until = seasonEnd(next.mode);
    await store(next);
    await audit(await actorOf(me), "season.save", NAME[next.mode], next.motion ? "مع الحركة" : "بدون حركة");
    revalidatePath("/", "layout");
    return { ok: true, saved: next };
  } catch (err) {
    console.error("saveSeason", err);
    return { ok: false };
  }
}
