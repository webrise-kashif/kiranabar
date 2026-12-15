import { expect, request, test, type APIRequestContext, type Page } from "@playwright/test";
import { API_URL } from "../playwright.config";

// The tests make their own product through the admin API (as the seeded
// admin) and delete it afterwards, so they don't depend on catalog data.
const RUN_ID = Date.now();
const COLLECTION = {
  name: `Smoke Test Shirts ${RUN_ID}`,
  slug: `smoke-test-shirts-${RUN_ID}`,
  status: "ACTIVE",
};
const PRODUCT = {
  name: `Smoke Test Tee ${RUN_ID}`,
  slug: `smoke-test-tee-${RUN_ID}`,
  sku: `SMOKE-${RUN_ID}`,
  price: "12.50",
  status: "ACTIVE",
  initialQuantity: 5,
};

let admin: APIRequestContext;
let productId: string;
let collectionId: string;

test.beforeAll(async () => {
  admin = await request.newContext({ baseURL: `${API_URL}/` });
  const login = await admin.post("auth/login", {
    data: { email: "admin@example.com", password: "dev-password-123" },
  });
  expect(login.ok(), "sign in as the seeded admin").toBe(true);

  const collection = await admin.post("collections", { data: COLLECTION });
  expect(collection.ok(), "create the smoke-test collection").toBe(true);
  collectionId = ((await collection.json()) as { data: { id: string } }).data.id;

  const created = await admin.post("products", { data: { ...PRODUCT, collectionId } });
  expect(created.ok(), "create the smoke-test product").toBe(true);
  productId = ((await created.json()) as { data: { id: string } }).data.id;
});

test.afterAll(async () => {
  // Archive, then permanently delete (cart lines referencing it cascade).
  await admin.delete(`products/${productId}`);
  await admin.delete(`products/${productId}/permanent`);
  await admin.delete(`collections/${collectionId}`);
  await admin.delete(`collections/${collectionId}/permanent`);
  await admin.dispose();
});

// Clear any guest cart a test created -- in afterEach so it also runs when the
// test fails. page.request shares the browser context's cookies.
test.afterEach(async ({ page }) => {
  await page.request.delete(`${API_URL}/cart`);
});

/**
 * What signals a broken store: uncaught exceptions (a client bundle that
 * fails to load shows up here), console errors, and server errors.
 *
 * Chrome logs every failed request as a console error too. Those are left
 * out: a signed-out shopper's header always probes /auth/me (401) and tries
 * one token refresh (401), which is expected. Real server failures are still
 * caught -- as 5xx responses.
 */
function trackBrowserErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error" && !message.text().startsWith("Failed to load resource")) {
      errors.push(`console.error: ${message.text()}`);
    }
  });
  page.on("response", (response) => {
    if (response.status() >= 500) errors.push(`${response.status()} ${response.url()}`);
  });
  return errors;
}

/**
 * The app sets [data-hydrated] once its client side has mounted (app.vue), so
 * it proves hydration -- a client bundle that fails to load never sets it.
 * On failure, reports the browser errors seen -- usually the why.
 */
async function expectHydrated(page: Page, errors: string[]) {
  try {
    await expect(page.locator("[data-hydrated]")).toBeAttached();
  } catch (error) {
    throw new Error(`The page didn't hydrate. Browser errors:\n${errors.join("\n") || "(none)"}`, {
      cause: error,
    });
  }
}

test("the landing page and the catalog load in the browser, hydrate, and list products", async ({
  page,
}) => {
  const errors = trackBrowserErrors(page);

  // Landing page: the newest products include the one just created.
  await page.goto("/");
  await expectHydrated(page, errors);
  await expect(
    page.getByRole("heading", { name: "Everything you need, all in one place" }),
  ).toBeVisible();
  await expect(
    page.locator("[data-new-arrivals]").getByRole("heading", { name: PRODUCT.name }),
  ).toBeVisible();

  // The catalog, via the header (client-side navigation).
  await page.getByRole("banner").getByRole("link", { name: "Shop" }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/products");
  await expect(page.getByRole("heading", { name: PRODUCT.name })).toBeVisible();
  expect(errors).toEqual([]);
});

test("an item added to the cart is still there after a full page reload", async ({ page }) => {
  const errors = trackBrowserErrors(page);

  await page.goto(`/products/${PRODUCT.slug}`);
  await expectHydrated(page, errors);
  await page.getByRole("main").getByRole("spinbutton", { name: "Quantity" }).fill("2");
  await page.getByRole("button", { name: "Add to cart" }).click();
  await expect(page.getByRole("status")).toHaveText("Added to cart.");

  // A full page load (typed URL), then a reload: the cart must come from the
  // browser's own session, not an empty server-side fetch.
  for (const load of [() => page.goto("/cart"), () => page.reload()]) {
    await load();
    await expectHydrated(page, errors);
    const line = page.locator("[data-cart-line]").filter({ hasText: PRODUCT.name });
    await expect(line).toBeVisible();
    await expect(line.getByRole("spinbutton")).toHaveValue("2");
    await expect(page.locator("[data-subtotal]")).toHaveText("Rs\u00a025");
  }
  expect(errors).toEqual([]);
});

test("a product listing adds to the cart from its quick view and from the card itself", async ({
  page,
}) => {
  const errors = trackBrowserErrors(page);
  const card = () => page.locator("article").filter({ hasText: PRODUCT.name });

  // Landing page: two from the quick view, without leaving the listing.
  await page.goto("/");
  await expectHydrated(page, errors);
  // The card's actions panel is hidden until the pointer is over the card.
  const actions = card().locator("[data-card-actions]");
  await expect(actions).toHaveCSS("opacity", "0");
  await card().hover();
  await expect(actions).toHaveCSS("opacity", "1");
  for (const name of ["Add to cart", "Quick view"]) {
    await expect(actions.getByRole("button", { name })).toHaveCSS("cursor", "pointer");
  }
  await actions.getByRole("button", { name: "Quick view" }).click();
  const dialog = page.getByRole("dialog", { name: PRODUCT.name });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Quantity").fill("2");
  await dialog.getByRole("button", { name: "Add to cart" }).click();
  await expect(dialog.getByRole("status")).toHaveText("Added to cart.");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL((url) => url.pathname === "/");

  // Catalog: one more straight from the card.
  await page.goto("/products");
  await expectHydrated(page, errors);
  await card().getByRole("button", { name: "Add to cart" }).click();
  await expect(card().getByRole("status")).toHaveText("Added to cart.");

  await page.goto("/cart");
  const line = page.locator("[data-cart-line]").filter({ hasText: PRODUCT.name });
  await expect(line.getByRole("spinbutton")).toHaveValue("3");
  expect(errors).toEqual([]);
});

test("a product card links its title to the product and its collection to the filtered catalog", async ({
  page,
}) => {
  const errors = trackBrowserErrors(page);
  const card = () => page.locator("article").filter({ hasText: PRODUCT.name });

  // From the catalog itself: the same page, a new ?collection=.
  await page.goto("/products");
  await expectHydrated(page, errors);
  await card().getByRole("link", { name: COLLECTION.name }).click();
  await expect(page).toHaveURL(
    (url) => url.pathname === "/products" && url.searchParams.get("collection") === collectionId,
  );
  await expect(page.getByLabel("Collection")).toHaveValue(collectionId);
  await expect(page.locator("article")).toHaveCount(1);

  const title = card().getByRole("link", { name: PRODUCT.name });
  await title.hover();
  await expect(title).toHaveCSS("text-decoration-line", "none");
  await title.click();
  await expect(page).toHaveURL((url) => url.pathname === `/products/${PRODUCT.slug}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(PRODUCT.name);
  expect(errors).toEqual([]);
});

test("the product page shows real stock and delivery, and a guest's wishlist survives a reload", async ({
  page,
}) => {
  const errors = trackBrowserErrors(page);

  await page.goto(`/products/${PRODUCT.slug}`);
  await expectHydrated(page, errors);
  // The smoke product starts with 5 in stock: low enough to warn.
  await expect(page.locator("[data-low-stock]")).toHaveText("Hurry, only 5 left!");
  await expect(page.locator("[data-delivery]")).toContainText("Expected delivery:");

  const quantity = page.getByRole("spinbutton", { name: "Quantity" });
  await page.getByRole("button", { name: "Increase quantity" }).click();
  await expect(quantity).toHaveValue("2");

  const wishlistButton = page.locator("button[data-wishlist]");
  await expect(wishlistButton).toHaveText("Add to wishlist");
  await wishlistButton.click();
  await expect(wishlistButton).toHaveText("Remove from wishlist");

  // A full page load, then a reload: the wishlist comes from the browser's
  // own guest cookie, not a server-side fetch without it.
  for (const load of [() => page.goto("/wishlist"), () => page.reload()]) {
    await load();
    await expectHydrated(page, errors);
    await expect(
      page.locator("[data-wishlist-item]").getByRole("link", { name: PRODUCT.name }),
    ).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test("a shopper signs in from a page that needs it, returns there, and logs out", async ({
  page,
}) => {
  const errors = trackBrowserErrors(page);

  // Checkout needs an account: its prompt sends you to /account and back.
  await page.goto("/checkout");
  await expectHydrated(page, errors);
  await expect(page.getByText("Sign in to check out")).toBeVisible();
  await page.getByRole("main").getByRole("link", { name: "Sign in" }).click();
  await expect(page).toHaveURL(
    (url) => url.pathname === "/account" && url.searchParams.get("redirect") === "/checkout",
  );

  // The seeded customer -- nothing is created.
  await page.getByLabel("Email").fill("customer@example.com");
  await page.getByLabel("Password").fill("dev-password-123");
  await page.getByRole("main").getByRole("button", { name: "Sign in" }).click();

  // Back on checkout. Then a full reload: right after signing in the page
  // knows the user from the login response, but after a reload only the
  // session cookie can -- so this is what proves the cookie works.
  // Compare the path exactly: a /\/checkout$/ pattern also matches
  // /account?redirect=/checkout, i.e. before signing in has finished.
  await expect(page).toHaveURL((url) => url.pathname === "/checkout");
  await page.reload();
  await expectHydrated(page, errors);
  await expect(page.getByRole("banner").getByRole("link", { name: "Account" })).toBeVisible();
  await expect(page.getByText("Sign in to check out")).toBeHidden();

  await page.getByRole("banner").getByRole("link", { name: "Account" }).click();
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page.getByRole("banner").getByRole("link", { name: "Sign in" })).toBeVisible();
  expect(errors).toEqual([]);
});
