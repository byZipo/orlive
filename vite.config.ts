import { resolve } from "node:path";
import { defineConfig } from "vite";

const web = resolve(import.meta.dirname, "web");

export default defineConfig({
  root: web,
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:3000",
      "/recordings": "http://localhost:3000",
      "/ws": { target: "ws://localhost:3000", ws: true },
    },
  },
  build: {
    outDir: resolve(import.meta.dirname, "dist/web"),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: resolve(web, "index.html"),
        surgeon: resolve(web, "surgeon.html"),
        watch: resolve(web, "watch.html"),
        replay: resolve(web, "replay.html"),
      },
    },
  },
});
