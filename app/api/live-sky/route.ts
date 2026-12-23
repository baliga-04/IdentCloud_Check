import { handleSky } from "../../../lib/live-sky";

export const runtime = "nodejs";

export function POST(request: Request) {
  // Local Next.js may rewrite request.url to localhost when bound to a loopback IP.
  const host = request.headers.get("host") ?? new URL(request.url).host;
  return handleSky(request, process.env.APP_ORIGIN || "http://" + host);
}
