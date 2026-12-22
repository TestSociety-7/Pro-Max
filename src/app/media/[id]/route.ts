import { getMedia } from "@/lib/db";

// Photos of products added from the admin. Each id is new for every upload,
// so a photo never changes and browsers may keep it for a year.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let m: Awaited<ReturnType<typeof getMedia>> = null;
  try {
    m = await getMedia(id);
  } catch {
    return new Response("unavailable", { status: 503 });
  }
  if (!m || !/^image\/(webp|jpeg|png)$/.test(m.mime)) return new Response("not found", { status: 404 });
  return new Response(new Uint8Array(m.data), {
    headers: {
      "Content-Type": m.mime,
      "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
