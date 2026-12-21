import { expect, request, test, type APIRequestContext, type Page } from "@playwright/test";
import { API_URL, STORE_URL } from "../playwright.config";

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
  // The top of the page: the slideshow when the database has live slides,
  // otherwise the standard banner.
  await expect(page.locator("[data-hero], [data-slideshow]").first()).toBeVisible();
  await expect(
    page.locator("[data-new-arrivals]").getByRole("heading", { name: PRODUCT.name }),
  ).toBeVisible();

  // The catalog, via the header (client-side navigation).
  const menu = page.getByRole("banner").getByRole("navigation", { name: "Main" });
  await menu.getByRole("link", { name: "Products", exact: true }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/products");
  await expect(page.getByRole("heading", { name: PRODUCT.name })).toBeVisible();

  // The same page, switched to another view from the menu while it's open.
  await menu.getByRole("link", { name: "Clearance sale" }).click();
  await expect(page).toHaveURL((url) => url.searchParams.get("filter") === "sale");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Clearance sale");
  expect(errors).toEqual([]);
});

test("the header stays at the top of the window while the page scrolls", async ({ page }) => {
  const errors = trackBrowserErrors(page);

  await page.goto("/");
  await expectHydrated(page, errors);
  await page.mouse.wheel(0, 1500);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(500);

  const header = page.getByRole("banner");
  await expect(header).toBeInViewport();
  expect((await header.boundingBox())?.y).toBe(0);
  // Still usable up there: the menu works from a scrolled page.
  await header
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Collections" })
    .click();
  await expect(page).toHaveURL((url) => url.pathname === "/collections");
  expect(errors).toEqual([]);
});

test("the home page slideshow shows the admin's slides and moves once hydrated", async ({
  page,
}) => {
  const headings = [`Smoke Slide A ${RUN_ID}`, `Smoke Slide B ${RUN_ID}`];
  // Typed on two lines in the admin's text box (Enter between them).
  const text = "Up to 50% off\nThis week only";
  const slideIds: string[] = [];
  try {
    for (const heading of headings) {
      const created = await admin.post("slides", {
        data: { imageUrl: "https://cdn.example.com/smoke-slide.jpg", heading, text },
      });
      expect(created.ok(), "create a smoke-test slide").toBe(true);
      slideIds.push(((await created.json()) as { data: { id: string } }).data.id);
    }

    const errors = trackBrowserErrors(page);
    // Still slides: autoplay mustn't move them while the test does.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expectHydrated(page, errors);

    // The database may hold real slides too, so go to this run's first one by its dot.
    const first = page.locator("[data-slide]").filter({ hasText: headings[0] });
    const position = Number((await first.getAttribute("aria-label"))!.split(" ")[0]);
    await page.getByRole("button", { name: `Go to slide ${position}` }).click();
    await expect(page.getByRole("heading", { name: headings[0] })).toBeVisible();
    // innerText reports a line break only where the browser actually shows one.
    expect(await first.locator("p").innerText()).toBe(text);

    await page.getByRole("button", { name: "Next slide" }).click();
    await expect(page.getByRole("heading", { name: headings[1] })).toBeVisible();
    await expect(page.getByRole("heading", { name: headings[0] })).toBeHidden();
    expect(errors).toEqual([]);
  } finally {
    for (const id of slideIds) await admin.delete(`slides/${id}`);
  }
});

test("an item added to the cart is still there after a full page reload", async ({ page }) => {
  const errors = trackBrowserErrors(page);
  // The header's bag icon, named with the cart's item count.
  const cartLink = (items: number) =>
    page.getByRole("banner").getByRole("link", { name: `Cart, ${items} items` });

  await page.goto(`/products/${PRODUCT.slug}`);
  await expectHydrated(page, errors);
  await expect(cartLink(0)).toBeVisible();
  await page.getByRole("main").getByRole("spinbutton", { name: "Quantity" }).fill("2");
  await page.getByRole("button", { name: "Add to cart" }).click();
  await expect(page.getByRole("status")).toHaveText("Added to cart.");
  await expect(cartLink(2)).toBeVisible();

  // A full page load (typed URL), then a reload: the cart must come from the
  // browser's own session, not an empty server-side fetch.
  for (const load of [() => page.goto("/cart"), () => page.reload()]) {
    await load();
    await expectHydrated(page, errors);
    const line = page.locator("[data-cart-line]").filter({ hasText: PRODUCT.name });
    await expect(line).toBeVisible();
    await expect(line.getByRole("spinbutton")).toHaveValue("2");
    await expect(page.locator("[data-subtotal]")).toHaveText("Rs\u00a025");
    await expect(cartLink(2)).toBeVisible();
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

test("a product card links its title to the product and its collection to the collection's page", async ({
  page,
}) => {
  const errors = trackBrowserErrors(page);
  const card = () => page.locator("article").filter({ hasText: PRODUCT.name });

  await page.goto("/products");
  await expectHydrated(page, errors);
  await card().getByRole("link", { name: COLLECTION.name }).click();
  await expect(page).toHaveURL((url) => url.pathname === `/collections/${COLLECTION.slug}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(COLLECTION.name);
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

test("a buyer reviews a delivered product, and the review is still theirs after a reload", async ({
  page,
}) => {
  const errors = trackBrowserErrors(page);
  const reviewed = {
    name: `Smoke Review Ring ${RUN_ID}`,
    slug: `smoke-review-ring-${RUN_ID}`,
    sku: `SMOKE-REVIEW-${RUN_ID}`,
    price: "900.00",
    status: "ACTIVE",
    initialQuantity: 3,
  };
  const created = await admin.post("products", { data: reviewed });
  expect(created.ok(), "create the product to review").toBe(true);
  const reviewedId = ((await created.json()) as { data: { id: string } }).data.id;

  try {
    // A new shopper (signed in on the browser's own cookies) whose order is
    // then delivered -- only buyers can review.
    const shopper = page.request;
    const registered = await shopper.post(`${API_URL}/auth/register`, {
      data: { email: `smoke-review-${RUN_ID}@example.com`, password: "dev-password-123" },
    });
    expect(registered.ok(), "register the buyer").toBe(true);
    await shopper.post(`${API_URL}/cart/items`, { data: { productId: reviewedId, quantity: 1 } });
    const order = await shopper.post(`${API_URL}/orders/checkout`, {
      data: {
        shippingAddress: {
          recipientName: "Sana Malik",
          phone: "0300 1234567",
          line1: "1 Mall Road",
          city: "Lahore",
          state: "Punjab",
          postalCode: "54000",
          country: "PK",
        },
      },
    });
    expect(order.ok(), "place the order").toBe(true);
    const orderId = ((await order.json()) as { data: { id: string } }).data.id;
    for (const status of ["CONFIRMED", "SHIPPED", "DELIVERED"]) {
      const advanced = await admin.patch(`orders/${orderId}/status`, { data: { status } });
      expect(advanced.ok(), `mark the order ${status}`).toBe(true);
    }

    await page.goto(`/products/${reviewed.slug}`);
    await expectHydrated(page, errors);
    const reviews = page.locator("section#reviews");
    await expect(reviews.getByText("No reviews yet.")).toBeVisible();

    // The form appears once the browser knows who's signed in.
    const form = reviews.locator("form");
    await expect(form.getByLabel("Name shown with your review")).toHaveValue("Sana M.");
    // Click the fourth star, as a shopper would (the radio itself is visually hidden).
    await form
      .locator("label")
      .filter({ has: page.getByRole("radio", { name: "4 stars" }) })
      .click();
    await expect(form.getByRole("radio", { name: "4 stars" })).toBeChecked();
    await form.getByLabel("Title").fill("Shines every day");
    await form.getByRole("button", { name: "Post review" }).click();

    await expect(reviews.getByText("Thanks for your review!")).toBeVisible();
    await expect(reviews.locator("[data-review]").getByText("Shines every day")).toBeVisible();

    // A full reload: the rating is server-rendered by the title, and the
    // buyer's own review comes back from their session cookie.
    await page.reload();
    await expectHydrated(page, errors);
    await expect(page.locator("a[data-rating]")).toContainText("4 · 1 review");
    await expect(reviews.locator("[data-my-review]")).toContainText("Your review");
    expect(errors).toEqual([]);

    await page.request.delete(`${API_URL}/products/${reviewedId}/reviews/mine`);
  } finally {
    // Ordered, so it can't be deleted outright -- archive it instead.
    await admin.delete(`products/${reviewedId}`);
  }
});

test("a guest checks out with cash on delivery, their order link survives a reload, and their details are remembered", async ({
  page,
}) => {
  const errors = trackBrowserErrors(page);
  const bought = {
    name: `Smoke Guest Necklace ${RUN_ID}`,
    slug: `smoke-guest-necklace-${RUN_ID}`,
    sku: `SMOKE-GUEST-${RUN_ID}`,
    price: "1500.00",
    status: "ACTIVE",
    initialQuantity: 3,
  };
  const created = await admin.post("products", { data: bought });
  expect(created.ok(), "create the product to buy").toBe(true);
  const boughtId = ((await created.json()) as { data: { id: string } }).data.id;

  try {
    await page.goto(`/products/${bought.slug}`);
    await expectHydrated(page, errors);
    await page.getByRole("button", { name: "Add to cart" }).click();
    await expect(page.getByRole("status")).toHaveText("Added to cart.");

    // No account: checkout asks for an email instead of a sign-in.
    await page.goto("/checkout");
    await expectHydrated(page, errors);
    const form = page.locator("form");
    await form.getByLabel("Email").fill(`smoke-guest-${RUN_ID}@example.com`);
    await form.getByLabel("Full name").fill("Bilal Ahmed");
    await form.getByLabel("Mobile number").fill("321 7654321");
    await form.getByLabel("Address", { exact: true }).fill("Flat 3, Block B, Clifton");
    await form.getByLabel("City").fill("Karachi");
    await form.getByLabel("Province").selectOption("Sindh");
    // A different billing address, in its own form below the delivery one.
    await form.getByLabel("Billing address is the same as delivery").uncheck();
    const billing = form.locator("[data-billing-address]");
    await billing.getByLabel("Full name").fill("Ahmed Enterprises");
    await billing.getByLabel("Address", { exact: true }).fill("Office 9, Blue Area");
    await billing.getByLabel("Province").selectOption("Islamabad Capital Territory");
    await billing.getByLabel("City").fill("Islamabad");
    await expect(form.getByRole("radio", { name: /Cash on delivery/ })).toBeChecked();
    await form.getByLabel("Save this information for next time").check();
    await form.getByRole("button", { name: "Place order" }).click();

    await expect(page).toHaveURL(
      (url) => url.pathname.startsWith("/orders/") && url.searchParams.has("token"),
    );
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Thank you! Your order has been placed.",
    );

    // A full reload: there's no session, so only the link's token can open it.
    await page.reload();
    await expectHydrated(page, errors);
    await expect(page.locator("[data-order-line]")).toContainText(bought.name);
    await expect(page.locator("[data-payment]")).toContainText("Cash on delivery");
    await expect(page.locator("[data-guest-link]")).toContainText("Bookmark this page");
    await expect(page.locator("address").first()).toContainText("+92 321 7654321");
    await expect(page.locator("[data-billing-address]")).toContainText("Ahmed Enterprises");

    // The guest can cancel from the same link (which also puts the stock back).
    page.once("dialog", (dialog) => void dialog.accept());
    await page.getByRole("button", { name: "Cancel order" }).click();
    await expect(page.getByRole("status")).toHaveText("Your order has been cancelled.");

    // Anyone with the order number and mobile number can track it -- no link, no account.
    const orderId = new URL(page.url()).pathname.split("/").pop()!;
    const reference = `#${orderId.replaceAll("-", "").slice(-8).toUpperCase()}`;
    await page.goto("/track-order");
    await expectHydrated(page, errors);
    await page.getByLabel("Order number").fill(reference);
    await page.getByLabel("Mobile number").fill("321 7654321");
    await page.getByRole("button", { name: "Track order" }).click();
    const tracking = page.locator("[data-tracking]");
    await expect(tracking.getByRole("heading", { name: `Order ${reference}` })).toBeVisible();
    await expect(tracking).toContainText("This order was cancelled.");
    await expect(tracking).toContainText("Delivering to Karachi");

    // Shopping again on this device: checkout is already filled in.
    await page.request.post(`${API_URL}/cart/items`, {
      data: { productId: boughtId, quantity: 1 },
    });
    await page.goto("/checkout");
    await expectHydrated(page, errors);
    const again = page.locator("form");
    await expect(again.getByLabel("Email")).toHaveValue(`smoke-guest-${RUN_ID}@example.com`);
    await expect(again.getByLabel("Full name").first()).toHaveValue("Bilal Ahmed");
    await expect(again.getByLabel("Mobile number").first()).toHaveValue("321 7654321");
    await expect(again.getByLabel("Province").first()).toHaveValue("Sindh");
    await expect(again.locator("[data-billing-address]").getByLabel("City")).toHaveValue(
      "Islamabad",
    );
    await expect(again.getByLabel("Save this information for next time")).toBeChecked();
    expect(errors).toEqual([]);
  } finally {
    await admin.delete(`products/${boughtId}`);
  }
});

test("search engines get a title, description, preview and product data in a product page's source", async ({
  request,
}) => {
  const listed = {
    name: `Smoke SEO Lamp ${RUN_ID}`,
    slug: `smoke-seo-lamp-${RUN_ID}`,
    sku: `SMOKE-SEO-${RUN_ID}`,
    description: "A brass table lamp.\n\nWarm light for reading.",
    price: "3200.00",
    salePrice: "2800.00",
    status: "ACTIVE",
    initialQuantity: 3,
    images: [{ url: "https://cdn.example.com/smoke-lamp.jpg", isPrimary: true }],
  };
  const created = await admin.post("products", { data: listed });
  expect(created.ok(), "create the product").toBe(true);
  const listedId = ((await created.json()) as { data: { id: string } }).data.id;

  try {
    // The raw HTML a crawler or WhatsApp's link preview gets -- no JavaScript runs.
    const res = await request.get(`/products/${listed.slug}`);
    expect(res.status()).toBe(200);
    const html = await res.text();
    const canonical = `${STORE_URL}/products/${listed.slug}`;

    expect(html).toMatch(/<html[^>]* lang="en"/);
    expect(html).toContain(`<title>${listed.name} | Kiranabar</title>`);
    expect(html).toContain(
      '<meta name="description" content="A brass table lamp. Warm light for reading.">',
    );
    expect(html).toContain(`<link rel="canonical" href="${canonical}">`);
    expect(html).toContain('<meta property="og:type" content="product">');
    expect(html).toContain(`<meta property="og:url" content="${canonical}">`);
    expect(html).toContain(
      '<meta property="og:image" content="https://cdn.example.com/smoke-lamp.jpg">',
    );
    expect(html).toContain('<meta property="og:site_name" content="Kiranabar">');
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image">');

    const ld = /<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/s.exec(html);
    expect(ld, "product data for Google").not.toBeNull();
    expect(JSON.parse(ld![1]!)).toMatchObject({
      "@type": "Product",
      name: listed.name,
      url: canonical,
      offers: {
        price: "2800.00",
        priceCurrency: "PKR",
        availability: "https://schema.org/InStock",
      },
    });
    // Delivery at the store's current fee, and the returns policy, for Google's listings.
    const { data: settings } = (await (
      await request.get(`${API_URL}/settings/checkout`)
    ).json()) as { data: { shippingFee: string } };
    expect(JSON.parse(ld![1]!).offers).toMatchObject({
      shippingDetails: {
        shippingRate: { value: settings.shippingFee, currency: "PKR" },
        shippingDestination: { addressCountry: "PK" },
      },
      hasMerchantReturnPolicy: { merchantReturnDays: 7 },
    });

    // The trail from home, for Google: this product is in no collection.
    const scripts = [
      ...html.matchAll(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs),
    ].map(
      (match) => JSON.parse(match[1]!) as { "@type": string; itemListElement?: { name: string }[] },
    );
    const trail = scripts.find((data) => data["@type"] === "BreadcrumbList");
    expect(trail?.itemListElement?.map((crumb) => crumb.name)).toEqual([
      "Home",
      "Products",
      listed.name,
    ]);

    // And in the Google Merchant Center feed, for Shopping listings.
    const feed = await request.get("/merchant-feed.xml");
    expect(feed.status()).toBe(200);
    expect(feed.headers()["content-type"]).toContain("xml");
    const xml = await feed.text();
    expect(xml).toContain(`<g:id>${listed.sku}</g:id>`);
    expect(xml).toContain(`<link>${canonical}</link>`);
    expect(xml).toContain("<g:sale_price>2800.00 PKR</g:sale_price>");
  } finally {
    await admin.delete(`products/${listedId}`);
  }
});

test("a product's id address moves to its name address, and a missing product is a real 404", async ({
  request,
}) => {
  const byId = await request.get(`/products/${productId}`, { maxRedirects: 0 });
  expect(byId.status()).toBe(301);
  expect(byId.headers().location).toBe(`/products/${PRODUCT.slug}`);

  const missing = await request.get("/products/no-such-product-anywhere");
  expect(missing.status()).toBe(404);
  const html = await missing.text();
  expect(html).toContain("Product not found");
  expect(html).toContain('<meta name="robots" content="noindex">');
});

test("the home page is titled and described, private pages stay out of search, and crawlers get robots.txt and a sitemap", async ({
  request,
}) => {
  const home = await (await request.get("/")).text();
  expect(home).toContain("<title>Kiranabar — Everything you need, all in one place</title>");
  expect(home).toMatch(/<meta name="description" content="Shop online at Kiranabar[^"]*">/);
  expect(home).toContain(`<link rel="canonical" href="${STORE_URL}/">`);
  // The favicon at 1x, 2x and 4x; the browser picks the size it needs.
  expect(home).toContain('<link rel="icon" type="image/png" sizes="16x16" href="/favicon.png">');
  expect(home).toContain('<link rel="icon" type="image/png" sizes="32x32" href="/favicon-2x.png">');
  expect(home).toContain('<link rel="icon" type="image/png" sizes="64x64" href="/favicon-4x.png">');
  expect(home).not.toContain("favicon.svg");
  for (const icon of ["/favicon.png", "/favicon-2x.png", "/favicon-4x.png"]) {
    const res = await request.get(icon);
    expect(res.status(), icon).toBe(200);
    expect(res.headers()["content-type"]).toBe("image/png");
  }
  expect(home).not.toContain('name="robots"');
  // The store itself, for Google, and a share image for link previews.
  expect(home).toContain('"@type":"OnlineStore"');
  expect(home).toContain(`<meta property="og:image" content="${STORE_URL}/og-image.png">`);
  // No size tags: a page with its own photo would inherit the wrong size.
  expect(home).not.toContain("og:image:width");
  const shareImage = await request.get("/og-image.png");
  expect(shareImage.status()).toBe(200);
  expect(shareImage.headers()["content-type"]).toBe("image/png");

  for (const path of ["/cart", "/checkout", "/account", "/orders", "/wishlist"]) {
    const html = await (await request.get(path)).text();
    expect(html, path).toContain('<meta name="robots" content="noindex">');
  }

  const robots = await request.get("/robots.txt");
  expect(robots.headers()["content-type"]).toContain("text/plain");
  const robotsText = await robots.text();
  expect(robotsText).toContain("Disallow: /checkout");
  expect(robotsText).toContain(`Sitemap: ${STORE_URL}/sitemap.xml`);

  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.headers()["content-type"]).toContain("xml");
  const xml = await sitemap.text();
  expect(xml).toContain(`<loc>${STORE_URL}/</loc>`);
  expect(xml).toContain(`<loc>${STORE_URL}/collections</loc>`);
  expect(xml).toContain(`<loc>${STORE_URL}/products/${PRODUCT.slug}</loc>`);
  expect(xml).not.toContain("/cart");
  for (const path of [
    "/track-order",
    "/contact",
    "/faq",
    "/about",
    "/policies/shipping",
    "/policies/returns",
  ]) {
    expect(xml).toContain(`<loc>${STORE_URL}${path}</loc>`);
  }
});

test("a collection's page is complete in the page source, with its products and trail", async ({
  request,
}) => {
  const res = await request.get(`/collections/${COLLECTION.slug}`);
  expect(res.status()).toBe(200);
  const html = await res.text();
  const canonical = `${STORE_URL}/collections/${COLLECTION.slug}`;

  expect(html).toContain(`<title>${COLLECTION.name} | Kiranabar</title>`);
  expect(html).toContain(`<link rel="canonical" href="${canonical}">`);
  expect(html).toMatch(new RegExp(`<h1[^>]*>${COLLECTION.name}</h1>`));
  expect(html).toContain(PRODUCT.name);

  const ld = /<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/s.exec(html);
  expect(ld, "breadcrumb data for Google").not.toBeNull();
  expect(JSON.parse(ld![1]!)).toMatchObject({
    "@type": "BreadcrumbList",
    itemListElement: [
      { position: 1, name: "Home" },
      { position: 2, name: "Collections" },
      { position: 3, name: COLLECTION.name, item: canonical },
    ],
  });
});

test("a collection's id address moves to its name address, and a missing one is a real 404", async ({
  request,
}) => {
  const byId = await request.get(`/collections/${collectionId}`, { maxRedirects: 0 });
  expect(byId.status()).toBe(301);
  expect(byId.headers().location).toBe(`/collections/${COLLECTION.slug}`);

  const missing = await request.get("/collections/no-such-collection-anywhere");
  expect(missing.status()).toBe(404);
  const html = await missing.text();
  expect(html).toContain("Collection not found");
  expect(html).toContain('<meta name="robots" content="noindex">');
});

test("filtered product lists stay out of search; the full list and collection pages don't", async ({
  request,
}) => {
  for (const path of [
    "/products?filter=sale",
    "/products?filter=new",
    `/products?collection=${collectionId}`,
  ]) {
    const html = await (await request.get(path)).text();
    expect(html, path).toContain('<meta name="robots" content="noindex, follow">');
  }
  const all = await (await request.get("/products")).text();
  expect(all).not.toContain('name="robots"');

  // A search is for shoppers, not search engines.
  const search = await (await request.get("/products?q=lamp")).text();
  expect(search).toContain('<meta name="robots" content="noindex, follow">');

  // Each page of the full list is its own indexable address -- one canonical, its own.
  const second = await (await request.get("/products?page=2")).text();
  expect(second).toContain("<title>Products — page 2 | Kiranabar</title>");
  expect(second).not.toContain('name="robots"');
  expect(second.match(/<link rel="canonical"[^>]*>/g)).toEqual([
    `<link rel="canonical" href="${STORE_URL}/products?page=2">`,
  ]);

  const xml = await (await request.get("/sitemap.xml")).text();
  expect(xml).toContain(`<loc>${STORE_URL}/collections/${COLLECTION.slug}</loc>`);
});

test("the help and policy pages are complete in the page source, with the real delivery charge", async ({
  request,
}) => {
  const shipping = await request.get("/policies/shipping");
  expect(shipping.status()).toBe(200);
  const html = await shipping.text();
  expect(html).toContain("<title>Shipping &amp; delivery | Kiranabar</title>");
  // Read from the store's settings while rendering on the server.
  expect(html).toMatch(/Delivery is (a flat Rs[^<]+ per order|free), anywhere in\s+Pakistan\./);

  const tracking = await (await request.get("/track-order")).text();
  expect(tracking).toContain("<title>Track your order | Kiranabar</title>");
  expect(tracking).not.toContain('name="robots"');

  const returns = await (await request.get("/policies/returns")).text();
  // A page without a photo of its own shares the store's image.
  expect(returns).toContain(`<meta property="og:image" content="${STORE_URL}/og-image.png">`);
  expect(returns).toContain("<title>Returns &amp; exchange policy | Kiranabar</title>");
  expect(returns).toContain("within 7 days of receiving it");
});

test("a missing page is a branded 404 that helps the shopper carry on", async ({
  page,
  request,
}) => {
  // What a crawler gets: a real 404, kept out of search.
  const res = await request.get("/no-such-page-anywhere");
  expect(res.status()).toBe(404);
  const html = await res.text();
  expect(html).toContain("<title>Page not found | Kiranabar</title>");
  expect(html).toContain('<meta name="robots" content="noindex">');
  // The raw HTML escapes the apostrophe; browsers show "can't".
  expect(html).toContain("We can&#39;t find that page");

  // What a shopper gets: the store's header and footer, and a working search.
  const errors = trackBrowserErrors(page);
  await page.goto("/no-such-page-anywhere");
  await expectHydrated(page, errors);
  await expect(page.getByRole("banner").getByRole("link", { name: "Kiranabar" })).toBeVisible();
  await expect(page.getByRole("contentinfo")).toContainText("All rights reserved");
  await page.getByRole("main").getByLabel("Search products").fill(PRODUCT.name);
  await page.getByRole("main").getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL(
    (url) => url.pathname === "/products" && url.searchParams.get("q") === PRODUCT.name,
  );
  await expect(page.locator("article").filter({ hasText: PRODUCT.name })).toBeVisible();
  expect(errors).toEqual([]);
});

test("a shopper signs in from a page that needs it, returns there, and logs out", async ({
  page,
}) => {
  const errors = trackBrowserErrors(page);

  // Order history needs an account: its prompt sends you to /account and back.
  await page.goto("/orders");
  await expectHydrated(page, errors);
  await expect(page.getByText("Sign in to see your orders")).toBeVisible();
  await page.getByRole("main").getByRole("link", { name: "Sign in" }).click();
  await expect(page).toHaveURL(
    (url) => url.pathname === "/account" && url.searchParams.get("redirect") === "/orders",
  );

  // The seeded customer -- nothing is created.
  await page.getByLabel("Email").fill("customer@example.com");
  await page.getByLabel("Password", { exact: true }).fill("dev-password-123");
  await page.getByRole("main").getByRole("button", { name: "Sign in" }).click();

  // Back on My orders. Then a full reload: right after signing in the page
  // knows the user from the login response, but after a reload only the
  // session cookie can -- so this is what proves the cookie works.
  // Compare the path exactly: a /\/orders$/ pattern also matches
  // /account?redirect=/orders, i.e. before signing in has finished.
  await expect(page).toHaveURL((url) => url.pathname === "/orders");
  await page.reload();
  await expectHydrated(page, errors);
  const accountButton = page.getByRole("banner").getByRole("button", { name: "Account" });
  await expect(accountButton).toBeVisible();
  await expect(page.getByText("Sign in to see your orders")).toBeHidden();

  // The account menu: My orders, and the account page (where Log out is).
  // A click elsewhere closes it -- a listener only the browser runs.
  await accountButton.click();
  await expect(page.getByRole("banner").getByRole("link", { name: "My orders" })).toBeVisible();
  await page.getByRole("main").click({ position: { x: 5, y: 5 } });
  await expect(page.getByRole("banner").getByRole("link", { name: "My orders" })).toBeHidden();
  await accountButton.click();
  await page.getByRole("banner").getByRole("link", { name: "My account" }).click();
  // The account page loads the shopper's recent orders in the browser.
  await expect(page.getByRole("heading", { name: "Recent orders" })).toBeVisible();
  await expect(page.getByText("Loading your orders…")).toBeHidden();
  await expect(page.getByText("We couldn't load your recent orders.")).toBeHidden();
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page.getByRole("banner").getByRole("link", { name: "Sign in" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("a shopper who forgot their password asks for a link, and a bad link says how to get a new one", async ({
  page,
}) => {
  const errors = trackBrowserErrors(page);

  await page.goto("/account");
  await expectHydrated(page, errors);
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/forgot-password");

  // No such account: the answer is the same either way, and nothing is created.
  await page.getByLabel("Email").fill(`smoke-nobody-${RUN_ID}@example.com`);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("status")).toContainText("Check your email");

  // A link that was never sent: the real API turns it down.
  await page.goto(`/reset-password?token=${"0".repeat(64)}`);
  await expectHydrated(page, errors);
  await page.getByLabel("New password").fill("a brand new password");
  await page.getByRole("button", { name: "Save new password" }).click();
  const alert = page.getByRole("alert");
  await expect(alert).toContainText("This reset link has expired or was already used");
  await alert.getByRole("link", { name: "Get a new link" }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/forgot-password");
  expect(errors).toEqual([]);
});

test("the store and the admin keep separate sessions in one browser", async ({ page }) => {
  const errors = trackBrowserErrors(page);
  // Sign in to the admin in this browser (page.request shares its cookies),
  // the way the Admin Portal does it.
  const asAdmin = { "X-Client-App": "admin" };
  const adminLogin = await page.request.post(`${API_URL}/auth/login`, {
    headers: asAdmin,
    data: { email: "admin@example.com", password: "dev-password-123" },
  });
  expect(adminLogin.ok(), "sign in to the admin").toBe(true);

  // The store isn't signed in by it.
  await page.goto("/account");
  await expectHydrated(page, errors);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();

  // Signing in to the store, then out of it, leaves the admin signed in.
  await page.getByLabel("Email").fill("customer@example.com");
  await page.getByLabel("Password", { exact: true }).fill("dev-password-123");
  await page.getByRole("main").getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("button", { name: "Log out" })).toBeVisible();
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();

  const me = await page.request.get(`${API_URL}/auth/me`, { headers: asAdmin });
  expect(me.status(), "the admin is still signed in").toBe(200);
  expect(((await me.json()) as { data: { user: { email: string } } }).data.user.email).toBe(
    "admin@example.com",
  );
  await page.request.post(`${API_URL}/auth/logout`, { headers: asAdmin, data: {} });
  expect(errors).toEqual([]);
});
