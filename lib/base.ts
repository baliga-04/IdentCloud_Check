// Subfolder the static site is served from, e.g. "/IdentCloud_Check" on GitHub Pages.
// Empty for Next.js, Cloudflare and any site at the root of its domain.
export const BASE = (process.env.NEXT_PUBLIC_BASE_PATH ?? "").replace(/\/+$/, "");
export const asset = (path: string) => BASE + path;
