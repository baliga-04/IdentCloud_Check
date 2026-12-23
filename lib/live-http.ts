// Shared server helpers for the live endpoints. Both endpoints accept only the
// rounded capture from weatherRequest() and answer with private, uncached JSON.
import { locationIssue, MAX_CAPTURE_AGE_MS, MAX_FIX_AGE_MS, type LiveCapture } from "./live-contract";

export const MINUTE = 60_000;
export const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
};

export function error(status: number, code: string) {
  return Response.json({ error: code }, {
    status, headers: status === 429 ? { ...headers, "Retry-After": "60" } : headers,
  });
}

export class TooLarge extends Error {}

// Bound both streams independently of optional Content-Length and compressed wire sizes.
export async function readBytes(message: Request | Response, limit: number, signal: AbortSignal): Promise<Uint8Array> {
  const length = message.headers.get("content-length");
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > limit)) throw new TooLarge();
  if (!message.body || signal.aborted) throw Error();
  const reader = message.body.getReader();
  const cancel = () => { void reader.cancel().catch(() => {}); };
  const bytes = new Uint8Array(limit);
  let offset = 0;
  signal.addEventListener("abort", cancel, { once: true });
  try {
    while (!signal.aborted) {
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.byteLength > limit) {
        cancel();
        throw new TooLarge();
      }
      bytes.set(value, offset);
      offset += value.byteLength;
    }
    if (signal.aborted) throw Error();
    return bytes.subarray(0, offset);
  } finally {
    signal.removeEventListener("abort", cancel);
    reader.releaseLock();
  }
}

export async function readText(message: Request | Response, limit: number, signal: AbortSignal) {
  return new TextDecoder("utf-8", { fatal: true }).decode(await readBytes(message, limit, signal));
}

export async function readJSON(message: Request | Response, limit: number, signal: AbortSignal): Promise<unknown> {
  return JSON.parse(await readText(message, limit, signal));
}

export function record(data: unknown): data is Record<string, unknown> {
  return typeof data === "object" && !!data && !Array.isArray(data);
}

export function validCapture(data: unknown, now: number): data is LiveCapture {
  if (!record(data) || !record(data.fix) || Object.keys(data).length !== 2 ||
      Object.keys(data.fix).length !== 4) return false;
  const { fix, capturedAt } = data as LiveCapture;
  return !locationIssue(fix, capturedAt) && Number.isInteger(fix.accuracy) &&
    Number.isInteger(fix.latitude * 10) && Number.isInteger(fix.longitude * 10) &&
    now - capturedAt <= MAX_CAPTURE_AGE_MS && Math.max(capturedAt, fix.timestamp) <= now + MAX_FIX_AGE_MS;
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const rad = Math.PI / 180;
  const a = Math.sin((lat2 - lat1) * rad / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin((lon2 - lon1) * rad / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, a)));
}

export function sameOrigin(request: Request, expectedOrigin: string) {
  try {
    const origin = new URL(expectedOrigin);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname);
    const site = request.headers.get("sec-fetch-site");
    return (origin.protocol === "https:" || (origin.protocol === "http:" && local)) &&
      request.headers.get("origin") === origin.origin && (!site || site === "same-origin") &&
      (request.headers.get("host") ?? new URL(request.url).host).toLowerCase() === origin.host;
  } catch {
    return false;
  }
}

// Method, origin, query and media-type checks shared by both endpoints.
export function rejectRequest(request: Request, expectedOrigin: string): Response | undefined {
  if (request.method !== "POST") return error(405, "method");
  if (!sameOrigin(request, expectedOrigin)) return error(403, "origin");
  if (new URL(request.url).search) return error(400, "query");
  if (!/^application\/json(?:;\s*charset=utf-8)?$/i.test(request.headers.get("content-type") ?? "") ||
      request.headers.has("content-encoding")) return error(415, "format");
}
