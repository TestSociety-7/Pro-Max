import { runJobs } from "@/lib/jobs";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Called only by the schedule in vercel.json; on Vercel this route has no public address. */
export async function POST(req: Request) {
  if (req.headers.get("ce-type") !== "com.vercel.schedule.v1beta") return new Response(null, { status: 404 });
  // the preview shares the live customers and orders: only the live site sends
  if (process.env.VERCEL && process.env.VERCEL_ENV !== "production") return new Response(null, { status: 204 });
  const r = await runJobs();
  console.log("jobs", r); // always, so the Vercel log shows that the schedule runs
  return Response.json(r);
}
