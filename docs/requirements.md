# Requirements — Initial Kiranabar MVP (Draft)

> **Status: draft baseline, not confirmed.** This is a conventional ecommerce MVP
> scope, written to give the team a concrete starting point — not a set of
> requirements gathered from stakeholders. Nothing here should be implemented
> until it's been reviewed and confirmed (or corrected) by the product owner.
> Treat every checkbox as a proposal, not a spec.

## Purpose

Give `apps/api`, `apps/store`, and `apps/admin` a shared, minimal definition of
"done" for a first release, so the architecture in `docs/architecture.md` has a
concrete target without the API contract (`docs/api-contract.md`) having to guess
at endpoints ahead of time.

## In scope for the MVP

### Customer-facing (Web Store, and later the React Native app)

- **Product catalog**: browse products, view a single product's detail page,
  browse by collection (a Collections page lists them all), keyword search,
  New arrivals (products added in the last 30 days), and Clearance sale
  (products with a sale price, on the product or a variant).
- **Header**: logo; a centred main menu (Home, Collections, New arrivals,
  Products, Clearance sale; behind a Menu button on phones); account,
  wishlist, and cart icons, the cart showing how many items it holds, and
  the account icon opening a menu with My account and My orders.
- **Product page**: quantity stepper; real-data cues only -- "Hurry, only N
  left!" at 5 or fewer in stock, "N sold in the last 24 hours" from actual
  (non-cancelled) orders, and an expected delivery window of 3–5 working
  days (Saturday and Sunday skipped, Pakistan time; public holidays not
  counted). No invented numbers (e.g. fake "N people viewing").
- **Home page slideshow**: the slides an admin set up (image, optional phone
  image, heading, text, and button), autoplaying every 5 seconds with
  arrows, dots, and swipe; paused on hover/focus and still for visitors who
  ask for reduced motion. Falls back to the standard banner when no slide
  is live.
- **Reviews from verified buyers**: once an order containing a product has
  been delivered, its buyer can rate it 1–5 stars with an optional title
  and text, under a name they choose (suggested as first name and last
  initial); one review per product each, which they can edit or delete.
  Reviews publish straight away. The product page shows the average,
  count, breakdown by stars, and the reviews (newest, highest, or lowest
  first, a page at a time); product cards show the stars and count; a
  delivered order links each item to its review form.
- **Wishlist**: save products to buy later, with or without an account
  (a guest's wishlist joins the account on sign-in, like the cart).
- **Enquiry**: a WhatsApp chat link about the product, to the store's
  WhatsApp number from Settings → Contact details.
- **Cart**: add/remove/update line items, persisted for a logged-in customer,
  usable without an account. Shows the delivery fee and the total.
- **Customer accounts**: register, log in, log out, view order history, manage a
  shipping address. "Forgot password?" emails a link (one hour, works once)
  to choose a new password; staff get the same on the admin's log in form.
- **Checkout**: with or without an account. A guest gives an email; a
  signed-in customer's account email is used. A guest can tick "Save this
  information for next time" (unticked by default): their email and
  address are then kept in that browser only — never sent to the server —
  and filled in on their next checkout there; unticking it forgets them. Delivery is within Pakistan
  only: full name, a required mobile number (any common spelling, stored
  as `+923001234567`; the form shows a fixed `+92`), address, optional landmark, city (with suggestions),
  province, optional postal code. The billing address is the delivery
  address unless the shopper unticks "Billing address is the same as
  delivery" and gives another (same fields; its mobile number is optional). Payment is
  **cash on delivery** — the
  only method until JazzCash/Easypaisa (or a gateway that offers them) is
  added. Delivery is shown as one method, "Flat rate" (3–5 working days),
  priced by the store-wide delivery fee — Rs 300 until staff change it —
  which is added below a free-delivery
  amount, and orders above an optional cash-on-delivery limit are refused.
- **Orders**: a placed order is visible to the customer who placed it — or,
  for a guest, to whoever has the order's link (it carries a one-time
  access token). Delivery status: placed → confirmed → shipped →
  delivered, or cancelled (before shipping) / returned (refused or sent
  back). Payment status is separate: a cash-on-delivery order becomes paid
  when it's delivered. Customers can cancel until the order ships.
  **Returning customers are confirmed automatically**: when an order's
  mobile number has a clean record -- at least one delivered order, none
  refused or cancelled -- it's created as confirmed, with no call
  (switchable in Delivery & payment settings, on by default). The order is
  marked "confirmed automatically" for staff, the customer's confirmation
  email says it's confirmed (no "we'll call you"), and no separate
  "confirmed" email is sent.

### Admin-facing (Admin Portal)

- **Product management**: create/edit/delete products (with optional
  variants like size/color), collections, and stock levels.
- **Formatted product descriptions**: staff type simple marks into a
  description -- `**bold**`, `*italic*`, lines starting with `- ` (bullets),
  `1. ` (numbered) or `# ` (headings), blank lines between paragraphs -- and
  the product page and quick view show the formatting. Typed HTML is shown as
  text, never as markup; search results and the Merchant Center feed get the
  words without the marks.
- **Slideshow**: add, edit, delete, and reorder the home page slides;
  switch each on/off and optionally schedule it (show from / until).
- **Reviews**: every review, filterable by status and stars; hide or show
  one (hidden reviews disappear from the store and its ratings), reply
  publicly, or delete it.
- **Images**: upload image files (JPEG, PNG, WebP, GIF; up to 5 MB) for
  products and collections, stored in an S3-compatible bucket. A product's
  photo can still be added by URL. Collection images show on the store's
  "Shop by collection" tiles.
- **Product video**: one per product -- a pasted YouTube link, or an
  uploaded MP4 or WebM (up to 50 MB). The store's product page opens on
  it -- first in the gallery, in the main photo's place -- and plays it
  only when the shopper presses play (a YouTube video's player loads only
  then). Choosing a photo, or a variant with its own photo, shows that
  instead. The product listings' quick view opens on it the same way.
- **Order management**: view orders (filter by status, e.g. those waiting
  to be confirmed), see the customer's phone and email with the history of
  other orders to the same phone (delivered / returned / cancelled) -- the
  number places a call, and a WhatsApp button next to it opens a chat with
  the buyer. While the order waits for confirmation, the message asks for
  it ("…your order #… (Rs …, cash on delivery). Please confirm your order:
  reply YES to confirm or NO to cancel."); staff then confirm or cancel
  here. A wa.me link can't carry buttons -- that needs the WhatsApp
  Business API. Later the message is just a greeting about the order -- and
  confirm, ship, deliver, cancel or mark returned. Cancelling and returning
  put the stock back.
- **Dashboard**: the admin's landing page shows what needs attention --
  orders to confirm, to ship and out for delivery, and reviews written this
  week, each opening its list -- and what's running low: on-sale products
  (or, for products with variants, each on-sale variant) at or below the
  low-stock level, lowest first, each opening its product.
- **Low-stock warnings**: staff choose the level in Delivery & payment
  ("Warn when stock falls to", 5 to start). The admin's Products list
  shows each product's stock on sale (by its variants, when it has them)
  with a "Low stock" or "Sold out" badge, and filters to "Running low"
  (also from `/products?stock=low`). When an order takes an item down to
  the level -- and again when it sells out -- the staff are emailed
  (`ORDER_NOTIFICATION_EMAILS`), not on every order in between. The
  store's "Hurry, only N left!" on product pages is separate (fixed at 5). Not a sales report:
  analytics stay out of scope.
- **Refunds**: on a delivered (so paid) order, staff record money paid
  back -- any amount, several times, never more than was paid in all --
  with how it was paid (bank transfer, JazzCash or Easypaisa), an optional
  transaction reference, and the items that came back, which go back into
  stock (never more units than were ordered). The order page shows every
  refund and what's left; the customer is emailed ("Refund sent", wording
  editable in Customer emails). The customer's own order page in the store
  shows each refund too (amount, how and when it was paid back, its
  transaction ID, what came back), a Refunded line under the total, and
  "N returned" on items sent back. A parcel refused at the door is RETURNED,
  never paid, so it has nothing to refund.
- **Email log** (Emails in the admin): every email the store tries to
  send -- recipient, subject, kind, order, time, and whether it was sent,
  saved to a file (development), failed (with why) or not sent (email
  switched off) -- newest first,
  filterable by result, each with a preview in a sandboxed frame. An
  order's page lists its own emails. A guest's private order link is
  hidden in the stored copy (`token=[hidden]`).
- **Contact details** (Settings → Contact details): the store's phone,
  WhatsApp number (both Pakistani mobiles, stored as +92…), email,
  location and opening hours. Shown in the store's footer, home, About,
  Contact, FAQ, policy, track-order and order pages, in its search-engine
  data, the product page's WhatsApp enquiry, and every customer email.
- **Delivery & payment settings**: the delivery fee, the free-delivery
  amount, the cash-on-delivery limit, and whether returning customers
  with a clean record are confirmed automatically.
- **Customer email wording** (Settings → Customer emails): the subject,
  heading and message of each customer email -- order confirmation,
  confirmed, shipped, delivered, cancelled, and the review reminder.
  `{order}` and `{name}` are filled in per customer; any other `{…}`, or a
  line break in a subject or heading, is refused. The order's details,
  buttons and the store's contact details are added automatically.
  "Reset to default" goes back to the built-in wording.
- **Customer visibility**: view customer accounts and their order history; search accounts by
  any part of an email or by a mobile number they ordered with (written
  any common way -- accounts hold no phone, orders do), and narrow by role. A
  Super admin changes roles from the list (asked to confirm) and can
  remove someone's staff access, making them a customer again (account,
  orders and reviews kept); nobody can change their own role, and the last
  Super admin can't be moved off it
  (read-only for the MVP — no impersonation, no editing customer data).

### Cross-cutting

- **Authentication** for both customer and admin roles, per the transport design
  in `docs/architecture.md` (httpOnly cookies for both web clients today, bearer
  tokens for the future mobile client) — one auth system, role-based access.
- **Order confirmation email**: sent to the order's email as soon as it's
  placed — items, delivery fee, total and cash due on delivery, what happens
  next (a confirmation call, 3–5 working days), the delivery and billing
  addresses, and links to view the order (a guest's carries their private
  access token) and to track it. Sending never holds up or fails an order.
  `EMAIL_PROVIDER` chooses SMTP (production), HTML files in
  `apps/api/.mail/` (development), or nothing.
- **Order status emails**: the customer is emailed when their order is
  confirmed, shipped, delivered, or cancelled (by the store or by them) —
  with the items, total, cash due while unpaid, a review invitation after
  delivery (account customers), and a link to the order (a guest's goes to
  Track your order, since their private link can't be resent). A refused
  parcel (returned) sends nothing.
- **Review reminders**: `REVIEW_REMINDER_DAYS` (default 3) after an account
  customer's order is delivered, they're emailed a "Write a review" link
  for each product still on sale that they haven't reviewed (guests can't
  review, so they're never asked). Checked hourly; each order is asked at
  most once. Orders delivered before this existed count as already asked.
- **New-order email to the store**: each new order is emailed to the staff
  (`ORDER_NOTIFICATION_EMAILS`, or the store's own address) with what's
  needed for the confirmation call — tap-to-call and WhatsApp links, how
  earlier orders to that number went (with a warning after refusals or
  cancellations) — plus the items with SKUs, cash to collect, addresses, and
  an "Open in admin" link. Replies go to the customer.
- **Track your order** (Web Store, `/track-order`): anyone with an order's
  number (#1A2B3C4D) and its mobile number sees its progress (placed →
  confirmed → shipped → delivered, or cancelled/returned), items, total,
  payment and any amount refunded — no account or link needed, nothing
  personal shown. My orders notes "Refunded Rs …" under a refunded order's
  total. Linked from
  the footer's Help column, the FAQ and the shipping page.
- **Collection pages** (Web Store): each collection has its own page at
  `/collections/:slug` — name, description, breadcrumb, subcollections and
  its products, paged with plain `?page=` links — linked from collection
  tiles and product cards, and listed in the sitemap. The filtered
  `/products?collection=` and `?filter=` views stay for browsing but are
  `noindex, follow`.
- **Help and policy pages** (Web Store): Contact us, FAQ, About us,
  Shipping & delivery, Returns & exchange policy (7 days; unused, tagged,
  original packaging, proof of purchase; request first; buyer pays return
  courier; refunds by bank transfer/JazzCash/Easypaisa to an account
  matching the order), Privacy policy, Terms & conditions — written into
  the store's code, linked from the footer's Help column and checkout. The
  shipping page reads its charges from the checkout settings; the store's
  contact details come from Settings → Contact details.
- **Search engines and link previews** (Web Store): every page has a title
  and description; product pages add their photo for WhatsApp/Facebook
  previews and schema.org Product data (price, stock, rating) for Google.
  Each page has one canonical address (a product found by id redirects to
  its slug), a missing product is a real 404, shoppers' private pages are
  `noindex`, and `/robots.txt` and a live `/sitemap.xml` guide crawlers.
  `NUXT_PUBLIC_SITE_URL` sets the public address they use. Product data
  also carries delivery (the current fee, Pakistan, 3–5 working days) and
  the 7-day returns policy, and `/merchant-feed.xml` lists every product on
  sale (variants as grouped items) for Google Merchant Center / Shopping. Product
  pages show a breadcrumb (Home › collection › product) with matching
  BreadcrumbList data; the home page describes the store (OnlineStore: name,
  logo, contact details, Islamabad) for Google; pages without a photo of
  their own share `public/og-image.png` in link previews. The Products list keeps
  its state in the address (`?page=`, `?q=` search, `?collection=`,
  `?filter=`), pages with plain Previous/Next links, and gives each page of
  the full list its own canonical address; searches and filtered views are
  `noindex, follow`. An unknown address shows a branded "We can't find that
  page" (`app/error.vue`, with the store's header and footer, a search box
  that works without JavaScript, and links onward) while still returning a
  real `404` and `noindex`; any other error shows "Something went wrong".
- **Pagination** on every list endpoint (products, orders, customers), using the
  shared `paginationQuerySchema` in `@kiranabar/validation`.

## Explicitly out of scope for the MVP

- Online payment (cards, JazzCash, Easypaisa) — cash on delivery only for
  now; needs a merchant account or payment gateway first.
- Linking a guest's past orders to an account they create later.
- SMS notifications.
- Discounts, coupons, promotions, or gift cards.
- Multi-currency or multi-region pricing/tax. The store sells in one
  currency, Pakistani rupees (PKR, shown as "Rs 1,500"); `STORE_CURRENCY`
  in `packages/validation` is the single place it's set.
- Inventory across multiple warehouses.
- Admin roles beyond a single "admin" role (no granular permission tiers yet).
- The React Native app itself — only the backend's readiness for it.
- Analytics/reporting dashboards.

## Suggested build order

Roughly the dependency order that keeps each slice testable end-to-end:

1. Authentication (customer + admin) — everything else needs a caller identity.
2. Product catalog (read-only) — the first real Prisma models, the first real
   endpoints, exercised by both the Web Store and the Admin Portal.
3. Product management (admin write access) — proves the role-based guard design.
4. Cart.
5. Checkout + orders (customer side).
6. Order management (admin side).

## Open questions for the product owner

These need answers before the corresponding feature can be scoped into
`docs/api-contract.md`:

- Which online payment provider (JazzCash and Easypaisa directly, or a
  gateway such as Safepay or PayFast), once a merchant account exists?
