import { defineConfig } from "vite";
import { resolve } from "node:path";

// Set NEXT_PUBLIC_BASE_PATH (e.g. "/IdentCloud_Check") to serve the static site from a subfolder.
const basePath = (process.env.NEXT_PUBLIC_BASE_PATH ?? "").replace(/\/+$/, "");

export default defineConfig({
  base: basePath + "/",
  // Keep even small font subsets on the same origin allowed by the site CSP.
  build: { assetsInlineLimit: path => /\.woff2?$/i.test(path) ? false : undefined },
  resolve: { alias: { "@": resolve("."), "next/image": resolve("pages-static/Image.tsx") } },
  define: {
    "process.env.NEXT_PUBLIC_BROWSER_INFERENCE": JSON.stringify("1"),
    "process.env.NEXT_PUBLIC_BASE_PATH": JSON.stringify(basePath),
  },
});
