import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";

export default defineNuxtConfig({
  compatibilityDate: "2025-07-15",
  devtools: { enabled: true },
  modules: ["@nuxt/eslint"],
  // Tailwind v4 via its Vite plugin -- the same setup as apps/admin.
  css: ["~/assets/css/main.css"],
  app: {
    head: {
      htmlAttrs: { lang: "en" },
      // The favicon at 1x, 2x and 4x; the browser picks the size it needs.
      link: [
        { rel: "icon", type: "image/png", sizes: "16x16", href: "/favicon.png" },
        { rel: "icon", type: "image/png", sizes: "32x32", href: "/favicon-2x.png" },
        { rel: "icon", type: "image/png", sizes: "64x64", href: "/favicon-4x.png" },
      ],
    },
  },
  vite: {
    plugins: [tailwindcss()],
    resolve: {
      // The shared workspace packages are imported from their TypeScript
      // source, which Vite compiles like the app's own code. Their dist/ is
      // CommonJS (for the NestJS API): served as-is, the client bundle
      // crashed on load ("does not provide an export named
      // 'createApiClient'"), and pre-bundling it instead (optimizeDeps) left
      // a cached copy Vite never rebuilt when a package changed -- renamed
      // exports came through as undefined until the cache was deleted.
      // An object, not an array: Nuxt merges it into its own aliases (#app,
      // ...), which an array would replace -- breaking @nuxt/test-utils.
      alias: Object.fromEntries(
        ["api-client", "types", "validation"].map((name) => [
          `@kiranabar/${name}`,
          fileURLToPath(new URL(`../../packages/${name}/src/index.ts`, import.meta.url)),
        ]),
      ),
    },
  },
  runtimeConfig: {
    public: {
      apiBaseUrl: "http://localhost:3000/api/v1",
      // The store's public address, no trailing slash -- for the official
      // (canonical) address of each page, link previews, robots.txt and the
      // sitemap. Set NUXT_PUBLIC_SITE_URL in production.
      siteUrl: "http://localhost:3001",
    },
  },
  typescript: {
    // Vite's oxc-based .vue transform can't resolve a nested `extends`
    // reaching outside .nuxt/, so the shared strict options are inlined
    // here (mirrors packages/config/tsconfig/base.json) instead.
    tsConfig: {
      compilerOptions: {
        strict: true,
        noUncheckedIndexedAccess: true,
        noImplicitOverride: true,
        noFallthroughCasesInSwitch: true,
        noUnusedLocals: true,
        noUnusedParameters: true,
      },
    },
  },
});
