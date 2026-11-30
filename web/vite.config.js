import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// `npm run build`        → normal static site in dist/ (deploy to Vercel / Netlify / Cloudflare Pages)
// `npm run build:single` → one self-contained dist-single/index.html (demo mode, easy to share)
export default defineConfig(({ mode }) => ({
  plugins: [react(), ...(mode === "single" ? [viteSingleFile()] : [])],
  base: "./",
  build: { outDir: mode === "single" ? "dist-single" : "dist" },
}));
