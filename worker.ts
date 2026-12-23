import { handleSky } from "./lib/live-sky";
import { handleWeather } from "./lib/live-weather";

type Bindings = {
  ASSETS: { fetch(request: Request): Promise<Response> };
  WEATHER_LIMIT: { limit(options: {key: string}): Promise<{ success: boolean }> };
};

const worker = {
  async fetch(request: Request, env: Bindings) {
    const url = new URL(request.url);
    const route = url.pathname === "/api/live-weather" ? "live-weather" : url.pathname === "/api/live-sky" ? "live-sky" : null;
    if (!route) return env.ASSETS.fetch(request);
    // A shared budget per endpoint, independent of the visitor's IP, GPS and cookies.
    const allowed = await env.WEATHER_LIMIT.limit({key: route}).catch(() => null);
    if (!allowed?.success) {
      return Response.json({ error: "busy" }, { status: allowed ? 429 : 503, headers: {
        "Retry-After": "60", "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
        "Cross-Origin-Resource-Policy": "same-origin",
        "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
      }});
    }
    return route === "live-sky" ? handleSky(request, url.origin) : handleWeather(request, url.origin);
  },
};

export default worker;
