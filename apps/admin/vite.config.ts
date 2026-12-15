import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
  },
  resolve: {
    // The shared workspace packages are imported from their TypeScript
    // source, which Vite compiles like the app's own code. Their dist/ is
    // CommonJS (for the NestJS API), which a browser can't import, and
    // pre-bundling it instead (optimizeDeps) left a cached copy in
    // node_modules/.vite that Vite never rebuilt when a package changed --
    // renamed exports came through as undefined until the cache was deleted.
    alias: [
      {
        find: /^@kiranabar\/(api-client|types|validation)$/,
        replacement: fileURLToPath(new URL("../../packages/$1/src/index.ts", import.meta.url)),
      },
    ],
  },
});
