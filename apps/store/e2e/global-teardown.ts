import { execSync } from "node:child_process";

/**
 * After a local run, removes what the tests had to leave behind: a product
 * with orders can only be archived, never deleted, so every test that
 * places an order would otherwise leave an archived product in the admin.
 * CI starts from an empty database each time, so there's nothing to do there.
 */
export default function globalTeardown(): void {
  if (process.env.CI) return;
  execSync("pnpm --filter @kiranabar/api db:clean-test-data", { stdio: "inherit" });
}
