import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Preview hostnames come from the sandbox; accept a comma-separated list so a
// moved preview keeps working alongside the previous one.
const previewHosts = (process.env.PREVIEW_HOSTNAME ?? "")
  .split(",")
  .map((host) => host.trim())
  .filter(Boolean);

export default defineConfig({
  plugins: [react()],
  // Stable asset filenames: a cached page shell then always points at files
  // that exist, instead of the previous build's hashed names.
  build: {
    rollupOptions: {
      output: {
        entryFileNames: "assets/app.js",
        chunkFileNames: "assets/[name].js",
        assetFileNames: "assets/[name][extname]",
      },
    },
  },
  server: {
    host: "0.0.0.0",
    port: 3000,
    strictPort: true,
    allowedHosts: previewHosts,
  },
});
