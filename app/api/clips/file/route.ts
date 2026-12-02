/**
 * Same-origin pass-through for uploaded clips. Vercel Blob doesn't send CORS headers, so a canvas that draws
 * the clip straight from Blob is "tainted" and can't be recorded into a video story. Range requests are
 * forwarded so Safari can still seek/play it.
 */
export async function GET(req: Request) {
  const u = new URL(req.url).searchParams.get("u") ?? "";
  let target: URL;
  try {
    target = new URL(u);
  } catch {
    return new Response("Bad url", { status: 400 });
  }
  if (target.protocol !== "https:" || !target.hostname.endsWith(".public.blob.vercel-storage.com") || !target.pathname.startsWith("/clips/")) {
    return new Response("Not allowed", { status: 403 });
  }
  const range = req.headers.get("range");
  const upstream = await fetch(target, { headers: range ? { range } : {} });
  if (!upstream.ok && upstream.status !== 206) return new Response("Not found", { status: upstream.status });
  const h = new Headers();
  for (const k of ["content-type", "content-length", "content-range", "accept-ranges", "etag", "last-modified"]) {
    const v = upstream.headers.get(k);
    if (v) h.set(k, v);
  }
  if (!h.has("accept-ranges")) h.set("accept-ranges", "bytes");
  h.set("cache-control", "public, max-age=86400");
  return new Response(upstream.body, { status: upstream.status, headers: h });
}
