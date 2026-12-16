import swc from "unplugin-swc";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    root: "./",
    include: ["test/**/*.e2e-spec.ts"],
    environment: "node",
    testTimeout: 30_000,
    // One file at a time: checkout.e2e-spec.ts changes the store-wide
    // checkout settings (delivery fee, cash-on-delivery limit), which
    // would leak into other files' checkouts if they ran alongside it.
    fileParallelism: false,
  },
  plugins: [swc.vite()],
});
