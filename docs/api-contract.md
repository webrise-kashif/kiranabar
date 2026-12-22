# API Contract — Principles & Structure

This document defines **how** the API is shaped, not **what** endpoints exist yet.
Concrete endpoints are added here as they're built against a confirmed requirement
in `docs/requirements.md` — this file is not the place to speculate about them
ahead of time.

## Base URL and versioning

```
https://<host>/api/v1/...
```

- `setGlobalPrefix('api')` + URI versioning (`VersioningType.URI`,
  `defaultVersion: '1'`) in `apps/api/src/main.ts`.
- A breaking change to an existing endpoint's contract means introducing `v2` for
  that route, not mutating `v1` in place. Additive changes (a new optional field,
  a new endpoint) don't require a version bump.

## Transport

- REST over HTTPS. JSON request and response bodies.
- `GET` for reads, `POST` for creation, `PATCH` for partial updates, `PUT` reserved
  for full replacement (unused until a resource needs it), `DELETE` for removal.
- In a `PATCH` body, an **omitted** field is left unchanged and an optional
  field sent as **`null`** is cleared (e.g. `{ "salePrice": null }` removes a
  product's sale price). Validation runs against the values the update will
  actually produce, so `{ "price": "15.00", "salePrice": null }` is valid even
  if the stored sale price was higher than 15.00. Supported today on products
  (`description`, `salePrice`, `collectionId`), variants (`salePrice`),
  images (`altText`; `variantId: null` moves a photo to the general gallery),
  and collections (`description`; `parentId: null` moves a collection to the top
  level). A `PATCH` never applies a create-time default: omitting `status`
  leaves it as it is.

## Response envelope

Every response — success or error — matches `@kiranabar/types`:

```ts
// Success
{ "data": T }

// Error
{ "error": { "code": string, "message": string, "details"?: unknown } }
```

Applied automatically for every controller via `ResponseEnvelopeInterceptor` and
`HttpExceptionFilter` (`apps/api/src/common`) — individual controllers/services
never construct this envelope by hand. Clients should always check for the
`error` key (`isApiErrorResponse()` from `@kiranabar/types`) rather than relying
on the HTTP status code alone.

`code` is always the `UPPER_SNAKE` name of the HTTP status (`BAD_REQUEST`,
`UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `INTERNAL_SERVER_ERROR`,
...) — one stable format for clients to match on. `message` is the
human-readable explanation; `details`, when present, carries structured data
(the Zod issues for a validation failure).

## Validation

Request bodies/query params are validated with **Zod**, via `nestjs-zod`'s
`ZodValidationPipe` (registered globally). A schema that's needed on both the
backend and a frontend form lives in `packages/validation` and is imported by
both sides — see `paginationQuerySchema` for the current example. A schema that's
purely internal to one endpoint's DTO can live alongside that endpoint in
`apps/api`.

A validation failure returns `400` with the standard error envelope; `details`
carries the underlying Zod issues.

## Pagination

List endpoints accept `page` (1-indexed) and `pageSize` query params, validated by
`paginationQuerySchema` (`@kiranabar/validation`), and respond with
`PaginatedResult<T>` (`@kiranabar/types`):

```ts
interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
```

This is the whole `data` payload for a list endpoint, i.e. the full response is
`{ "data": { "items": [...], "total": 137, "page": 1, "pageSize": 20 } }`.

## Authentication & authorization

**Implemented** — full design in `docs/authentication.md`. Summary of what
it means for the wire contract:

- Every route requires a valid session (cookie or `Authorization: Bearer`)
  **unless explicitly marked public** — `/health`, `/auth/register`,
  `/auth/login`, `/auth/refresh`, `/auth/logout`, and the catalog read
  endpoints (see "What exists today" below). This is enforced by a
  globally-registered guard, not opt-in per route.
- Web Store & Admin Portal: httpOnly, secure cookies. Future React Native
  app: `Authorization: Bearer <token>`, negotiated via the
  `X-Client-Platform` request header (see `docs/authentication.md`). The
  Admin Portal also sends `X-Client-App: admin`, which keeps its session in
  cookies of its own (`admin_access_token`/`admin_refresh_token`), apart
  from the Web Store's -- see "Separate store and admin sessions" there.
- One token format, one user/session model — the transport is what differs,
  not the underlying auth system.
- Authorization is role-based (`CUSTOMER` / `ADMIN` / `SUPER_ADMIN`) via
  `@Roles(...)` + a globally-registered `RolesGuard` on top of whichever
  endpoint needs it.
- A request with no/invalid/expired credentials gets `401`; valid
  credentials but the wrong role get `403` — both via the standard error
  envelope, never a silently-empty or filtered response.

## How clients consume this API

All three clients talk to the API the same way, through `@kiranabar/api-client`'s
`createApiClient()` — never `fetch`/`$fetch`/`axios` called directly against
`/api/v1/...` from application code:

| Client                | Base URL source                                                | Auth transport                  |
| --------------------- | -------------------------------------------------------------- | ------------------------------- |
| Web Store (Nuxt)      | `runtimeConfig.public.apiBaseUrl` (`NUXT_PUBLIC_API_BASE_URL`) | `useCredentials: true` (cookie) |
| Admin Portal (Vite)   | `import.meta.env.VITE_API_BASE_URL`                            | `useCredentials: true` (cookie) |
| React Native (future) | a build-time/config value, TBD when that app is scaffolded     | `getAccessToken()` (bearer)     |

Each app wraps the generic client in its own composable/hook (see
`apps/store/app/composables/{useApiClient,useAuth}.ts` and
`apps/admin/src/auth/AuthContext.tsx` for the current pattern) rather than
the shared package exposing per-endpoint methods — see
`docs/architecture.md`'s "Shared packages" section for why.

## Errors

Use Nest's standard `HttpException` subclasses (`BadRequestException`,
`NotFoundException`, `ForbiddenException`, `UnauthorizedException`, etc.) — the
global filter normalizes whatever Nest produces into the shared envelope, so
handlers should throw the semantically correct exception rather than
hand-rolling a response.

An `HttpException`'s message is shown to the client as written, so only put
client-appropriate text in it. Any other error (a Prisma failure, a bug, a
thrown non-`Error`) is treated as unexpected: the client gets a generic
`500` (`{ "code": "INTERNAL_SERVER_ERROR", "message": "Internal server error" }`)
and the full message and stack trace are logged server-side. Express
middleware errors marked client-safe (`expose: true`, always 4xx — e.g. a
`413 PAYLOAD_TOO_LARGE` for an oversized body) keep their own status and
message.

## What exists today

| Method   | Path                                                 | Access                              | Purpose                                                                                                                                                                                                                                                      |
| -------- | ---------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET`    | `/api/v1/health`                                     | Public                              | Liveness check; `{ data: { status: "ok", timestamp } }`                                                                                                                                                                                                      |
| `POST`   | `/api/v1/auth/register`                              | Public                              | Register a new CUSTOMER account and start a session                                                                                                                                                                                                          |
| `POST`   | `/api/v1/auth/login`                                 | Public                              | Start a session for an existing account                                                                                                                                                                                                                      |
| `POST`   | `/api/v1/auth/logout`                                | Public (idempotent)                 | Revoke the current session                                                                                                                                                                                                                                   |
| `POST`   | `/api/v1/auth/forgot-password`                       | Public                              | Email a one-hour, single-use password reset link (same answer whether or not the account exists)                                                                                                                                                             |
| `POST`   | `/api/v1/auth/reset-password`                        | Public                              | Set a new password from the link; signs the account out everywhere                                                                                                                                                                                           |
| `GET`    | `/api/v1/auth/me`                                    | Any authenticated user              | The caller's own account                                                                                                                                                                                                                                     |
| `POST`   | `/api/v1/auth/refresh`                               | Public (refresh token required)     | Rotate to a new access/refresh token pair                                                                                                                                                                                                                    |
| `GET`    | `/api/v1/users`                                      | `ADMIN`, `SUPER_ADMIN`              | Paginated user list                                                                                                                                                                                                                                          |
| `PATCH`  | `/api/v1/users/:id/role`                             | `SUPER_ADMIN`                       | Change a user's role                                                                                                                                                                                                                                         |
| `GET`    | `/api/v1/collections`                                | Public, role-aware                  | Paginated collection list                                                                                                                                                                                                                                    |
| `GET`    | `/api/v1/collections/:idOrSlug`                      | Public, role-aware                  | One collection with its direct children                                                                                                                                                                                                                      |
| `POST`   | `/api/v1/collections`                                | `ADMIN`, `SUPER_ADMIN`              | Create a collection                                                                                                                                                                                                                                          |
| `PATCH`  | `/api/v1/collections/:id`                            | `ADMIN`, `SUPER_ADMIN`              | Update a collection                                                                                                                                                                                                                                          |
| `DELETE` | `/api/v1/collections/:id`                            | `ADMIN`, `SUPER_ADMIN`              | Archive a collection (soft delete)                                                                                                                                                                                                                           |
| `DELETE` | `/api/v1/collections/:id/permanent`                  | `ADMIN`, `SUPER_ADMIN`              | Permanently delete an already-archived collection (hard delete)                                                                                                                                                                                              |
| `POST`   | `/api/v1/uploads/images`                             | `ADMIN`, `SUPER_ADMIN`              | Upload an image (multipart `file`: JPEG/PNG/WebP/GIF, max 5 MB); returns `{ url }`                                                                                                                                                                           |
| `POST`   | `/api/v1/uploads/videos`                             | `ADMIN`, `SUPER_ADMIN`              | Upload a product video (multipart `file`: MP4/WebM, max 50 MB); returns `{ url }` for the product's `videoUrl`                                                                                                                                               |
| `GET`    | `/api/v1/products`                                   | Public, role-aware                  | Paginated, filterable product list                                                                                                                                                                                                                           |
| `GET`    | `/api/v1/products/:idOrSlug`                         | Public, role-aware                  | One product, plus `soldLast24Hours` (units in non-cancelled orders)                                                                                                                                                                                          |
| `POST`   | `/api/v1/products`                                   | `ADMIN`, `SUPER_ADMIN`              | Create a product (with optional initial images/stock and `videoUrl`: a YouTube link or an uploaded video)                                                                                                                                                    |
| `PATCH`  | `/api/v1/products/:id`                               | `ADMIN`, `SUPER_ADMIN`              | Update a product (`videoUrl: null` removes the video)                                                                                                                                                                                                        |
| `DELETE` | `/api/v1/products/:id`                               | `ADMIN`, `SUPER_ADMIN`              | Archive a product (soft delete)                                                                                                                                                                                                                              |
| `DELETE` | `/api/v1/products/:id/permanent`                     | `ADMIN`, `SUPER_ADMIN`              | Permanently delete an already-archived product (hard delete)                                                                                                                                                                                                 |
| `POST`   | `/api/v1/products/:id/images`                        | `ADMIN`, `SUPER_ADMIN`              | Add an image                                                                                                                                                                                                                                                 |
| `PATCH`  | `/api/v1/products/:id/images/:id`                    | `ADMIN`, `SUPER_ADMIN`              | Update an image (position, alt text, primary)                                                                                                                                                                                                                |
| `DELETE` | `/api/v1/products/:id/images/:id`                    | `ADMIN`, `SUPER_ADMIN`              | Remove an image                                                                                                                                                                                                                                              |
| `GET`    | `/api/v1/products/:id/inventory`                     | `ADMIN`, `SUPER_ADMIN`              | Current stock counts                                                                                                                                                                                                                                         |
| `PATCH`  | `/api/v1/products/:id/inventory`                     | `ADMIN`, `SUPER_ADMIN`              | Adjust stock (optimistic concurrency, see below)                                                                                                                                                                                                             |
| `POST`   | `/api/v1/products/:id/variants`                      | `ADMIN`, `SUPER_ADMIN`              | Create a variant (own sku/price/attributes/stock) -- see "Product Variant"                                                                                                                                                                                   |
| `PATCH`  | `/api/v1/products/:id/variants/:variantId`           | `ADMIN`, `SUPER_ADMIN`              | Update a variant                                                                                                                                                                                                                                             |
| `DELETE` | `/api/v1/products/:id/variants/:variantId`           | `ADMIN`, `SUPER_ADMIN`              | Archive a variant (soft delete)                                                                                                                                                                                                                              |
| `DELETE` | `/api/v1/products/:id/variants/:variantId/permanent` | `ADMIN`, `SUPER_ADMIN`              | Permanently delete an already-archived variant (hard delete)                                                                                                                                                                                                 |
| `GET`    | `/api/v1/products/:id/variants/:variantId/inventory` | `ADMIN`, `SUPER_ADMIN`              | The variant's own stock counts, independent of the product's                                                                                                                                                                                                 |
| `PATCH`  | `/api/v1/products/:id/variants/:variantId/inventory` | `ADMIN`, `SUPER_ADMIN`              | Adjust the variant's own stock                                                                                                                                                                                                                               |
| `GET`    | `/api/v1/cart`                                       | Public (guest or logged-in)         | The caller's own cart                                                                                                                                                                                                                                        |
| `POST`   | `/api/v1/cart/items`                                 | Public (guest or logged-in)         | Add an item (optionally pinned to a `variantId`), or increase its quantity                                                                                                                                                                                   |
| `PATCH`  | `/api/v1/cart/items/:productId`                      | Public (guest or logged-in)         | Set a line item's quantity -- `?variantId=` addresses that variant's line, omitted addresses the no-variant line                                                                                                                                             |
| `DELETE` | `/api/v1/cart/items/:productId`                      | Public (guest or logged-in)         | Remove a line item -- same `?variantId=` addressing                                                                                                                                                                                                          |
| `DELETE` | `/api/v1/cart`                                       | Public (idempotent)                 | Empty the cart                                                                                                                                                                                                                                               |
| `GET`    | `/api/v1/wishlist`                                   | Public (guest or logged-in)         | The caller's saved products (ACTIVE only), newest first                                                                                                                                                                                                      |
| `POST`   | `/api/v1/wishlist/items`                             | Public (guest or logged-in)         | Save `{ productId }` (idempotent; 404 unless ACTIVE)                                                                                                                                                                                                         |
| `DELETE` | `/api/v1/wishlist/items/:productId`                  | Public (guest or logged-in)         | Remove a saved product                                                                                                                                                                                                                                       |
| `GET`    | `/api/v1/slides`                                     | Public                              | The live home page slides (switched on, within their dates), in display order -- the same for every caller                                                                                                                                                   |
| `GET`    | `/api/v1/slides/all`                                 | `ADMIN`, `SUPER_ADMIN`              | Every slide, hidden and scheduled ones included, in display order                                                                                                                                                                                            |
| `GET`    | `/api/v1/slides/:id`                                 | `ADMIN`, `SUPER_ADMIN`              | One slide                                                                                                                                                                                                                                                    |
| `POST`   | `/api/v1/slides`                                     | `ADMIN`, `SUPER_ADMIN`              | Add a slide (goes last)                                                                                                                                                                                                                                      |
| `PATCH`  | `/api/v1/slides/:id`                                 | `ADMIN`, `SUPER_ADMIN`              | Edit a slide (`null` clears an optional field; rules re-checked against the stored slide)                                                                                                                                                                    |
| `PUT`    | `/api/v1/slides/order`                               | `ADMIN`, `SUPER_ADMIN`              | Reorder: `{ ids }` must list every slide exactly once (400 otherwise)                                                                                                                                                                                        |
| `DELETE` | `/api/v1/slides/:id`                                 | `ADMIN`, `SUPER_ADMIN`              | Delete a slide (hard delete; there's no history to keep)                                                                                                                                                                                                     |
| `GET`    | `/api/v1/products/:idOrSlug/reviews`                 | Public                              | Visible reviews, a page at a time (`page`, `pageSize` ≤ 50, default 10; `sort` `newest`/`highest`/`lowest`), plus `summary` (`average`, `count`, `breakdown`)                                                                                                |
| `GET`    | `/api/v1/products/:idOrSlug/reviews/mine`            | Authenticated                       | The caller's review (with its `status`), `canReview` (an order with the product was delivered), and a `suggestedName`                                                                                                                                        |
| `PUT`    | `/api/v1/products/:idOrSlug/reviews/mine`            | Authenticated                       | Write or rewrite the caller's review (a rewrite replaces it whole; a hidden one stays hidden); `403` without a delivered order of the product                                                                                                                |
| `DELETE` | `/api/v1/products/:idOrSlug/reviews/mine`            | Authenticated                       | Delete the caller's review (`404` if they have none)                                                                                                                                                                                                         |
| `GET`    | `/api/v1/reviews`                                    | `ADMIN`, `SUPER_ADMIN`              | Every review, newest first, with its product and the reviewer's email; filter by `status`, `rating`, `productId`                                                                                                                                             |
| `PATCH`  | `/api/v1/reviews/:id`                                | `ADMIN`, `SUPER_ADMIN`              | Hide/show (`status`) and/or set or clear (`null`) the public `reply`                                                                                                                                                                                         |
| `DELETE` | `/api/v1/reviews/:id`                                | `ADMIN`, `SUPER_ADMIN`              | Delete a review                                                                                                                                                                                                                                              |
| `POST`   | `/api/v1/orders/checkout`                            | Public (guest or logged-in)         | Turn the caller's cart (account's, or the guest cart token's) into a cash-on-delivery order; a guest must give `email` and gets a one-time `accessToken`                                                                                                     |
| `GET`    | `/api/v1/orders`                                     | Any authenticated user, role-aware  | Own orders (`CUSTOMER`) or every order, optionally filtered by `userId` (`ADMIN`/`SUPER_ADMIN`); anyone may filter by `status`                                                                                                                               |
| `GET`    | `/api/v1/orders/:id`                                 | Logged-in (role-aware) or `?token=` | One order -- own only (`CUSTOMER`), any (`ADMIN`/`SUPER_ADMIN`), or the guest order the token belongs to; `401` with neither                                                                                                                                 |
| `PATCH`  | `/api/v1/orders/:id/cancel`                          | Owner, or `?token=`                 | Cancel an order until it ships (`PLACED` or `CONFIRMED`); restores stock                                                                                                                                                                                     |
| `PATCH`  | `/api/v1/orders/:id/status`                          | `ADMIN`, `SUPER_ADMIN`              | Move an order: `PLACED`→`CONFIRMED`→`SHIPPED`→`DELIVERED`, or `CANCELLED` before shipping / `RETURNED` after (both restock)                                                                                                                                  |
| `POST`   | `/api/v1/orders/:id/refunds`                         | `ADMIN`, `SUPER_ADMIN`              | Record a refund on a delivered, paid order: `{ amount, method, reference?, items: [{ orderItemId, quantity }] }`; returned items go back into stock. `409` if more than is left to refund or to come back, or if another refund was saved at the same moment |
| `GET`    | `/api/v1/dashboard`                                  | `ADMIN`, `SUPER_ADMIN`              | What needs attention: `{ orders: { toConfirm, toShip, outForDelivery }, lowStock: { threshold, count, items }, reviews: { lastSevenDays } }`                                                                                                                 |
| `GET`    | `/api/v1/orders/:id/customer-history`                | `ADMIN`, `SUPER_ADMIN`              | How the other orders to the same mobile number went: `{ phone, orders, delivered, cancelled, returned }`                                                                                                                                                     |
| `POST`   | `/api/v1/orders/track`                               | Public                              | "Track your order": `{ reference, phone }` must both match; returns progress and contents only (`OrderTracking`), `404` otherwise                                                                                                                            |
| `GET`    | `/api/v1/settings/checkout`                          | Public                              | `{ shippingFee, freeShippingThreshold, cashOnDeliveryLimit }` (the last two `null` when off)                                                                                                                                                                 |
| `PUT`    | `/api/v1/settings/checkout`                          | `ADMIN`, `SUPER_ADMIN`              | Replace the checkout settings (blank or `null` switches an optional amount off)                                                                                                                                                                              |
| `GET`    | `/api/v1/settings/emails`                            | `ADMIN`, `SUPER_ADMIN`              | Every customer email's wording: `[{ kind, subject, heading, message, isDefault }]`                                                                                                                                                                           |
| `PUT`    | `/api/v1/settings/emails/:kind`                      | `ADMIN`, `SUPER_ADMIN`              | Set one email's `{ subject, heading, message }`; only `{order}`/`{name}` placeholders. Unknown `kind` → `404`                                                                                                                                                |
| `DELETE` | `/api/v1/settings/emails/:kind`                      | `ADMIN`, `SUPER_ADMIN`              | Back to the default wording; returns it                                                                                                                                                                                                                      |

Full request/response contracts for the `auth`/`users` rows are in
`docs/authentication.md`'s "API endpoints" section. The catalog contracts
are below.

"Public, role-aware" means no authentication is required, but the response
differs by caller: an anonymous or `CUSTOMER` caller only ever sees
`status: "ACTIVE"` items (even if they explicitly request another status),
while `ADMIN`/`SUPER_ADMIN` see every status by default and can filter to a
specific one. See `docs/architecture.md`'s "Product catalog: visibility and
concurrency" for how this is enforced.

### Collection

```json
// POST /api/v1/collections  (ADMIN/SUPER_ADMIN)
{ "name": "Shirts", "slug": "shirts", "parentId": "01a0...", "status": "ACTIVE" }

// 201
{ "data": { "id": "...", "name": "Shirts", "slug": "shirts", "description": null,
            "status": "ACTIVE", "parentId": "01a0...", "createdAt": "...", "updatedAt": "..." } }

// GET /api/v1/collections/shirts
{ "data": { "id": "...", "name": "Shirts", "slug": "shirts", "status": "ACTIVE",
            "parentId": "01a0...", "children": [], "createdAt": "...", "updatedAt": "..." } }
```

`409` for a duplicate slug or a collection set as its own parent; `404` for a
missing collection, or a non-`ACTIVE` one when the caller isn't staff.

### Product

```json
// POST /api/v1/products  (ADMIN/SUPER_ADMIN)
{
  "name": "Classic Tee", "slug": "classic-tee", "sku": "TSHIRT-001",
  "price": "24.99", "salePrice": "19.99", "currency": "PKR", "status": "ACTIVE",
  "collectionId": "01a0...", "initialQuantity": 100,
  "images": [{ "url": "https://cdn.example.com/tee.jpg", "isPrimary": true }]
}

// 201
{
  "data": {
    "id": "...", "name": "Classic Tee", "slug": "classic-tee", "sku": "TSHIRT-001",
    "price": "24.99", "salePrice": "19.99", "currency": "PKR", "status": "ACTIVE",
    "collectionId": "01a0...", "collection": { "id": "01a0...", "name": "Shirts", "slug": "shirts" },
    "images": [{ "id": "...", "url": "https://cdn.example.com/tee.jpg", "altText": null,
                 "position": 0, "isPrimary": true, "variantId": null }],
    "inventory": { "quantityAvailable": 100, "quantityReserved": 0, "version": 0 },
    "variants": [],
    "createdAt": "...", "updatedAt": "..."
  }
}
```

`price`/`salePrice` are strings on the wire in both directions — never a
JSON number — to keep money out of floating-point representation entirely
(see `docs/database.md`). `salePrice`, when set, must be less than `price`;
violating this is `400` on create, and on update if both are present in the
same request (an update that only touches `salePrice` is checked against
the product's current stored `price` in the service layer, not statically).

`currency` (on products and variants) defaults to `"PKR"` and is the only
accepted value — the store sells in a single currency for the MVP, so a
cart never mixes currencies. Anything else is `400` (`"Only PKR is
supported"`, case-insensitive).

`GET /api/v1/products` accepts `page`, `pageSize`, `collectionId`, `status`
(role-aware, see above), `search` (case-insensitive, matches product
name), `onSale` (`true`: only products with a `salePrice` on the product
or on a variant the caller can see), and `newArrivals` (`true`: only
products added in the last 30 days) query params. `onSale`/`newArrivals`
take `true`/`false`; anything else is `400`.

Every product (lists, the product page, the wishlist) carries `rating`:
`{ average, count }` from its **visible** reviews -- `average` is to one
decimal place, `null` with no reviews. `409` for a duplicate `slug` or `sku`.

`variants` is always present (an empty array for a product with none) --
see "Product Variant" below. It's an optional, additive sub-resource:
`price`/`sku`/`status`/`inventory` on `Product` itself never change
because of variants.

### Product Variant

```json
// POST /api/v1/products/:id/variants  (ADMIN/SUPER_ADMIN)
{
  "sku": "TSHIRT-001-RED-M", "price": "26.99", "attributes": { "color": "Red", "size": "M" },
  "initialQuantity": 10
}

// 201
{
  "data": {
    "id": "...", "productId": "01a0...", "sku": "TSHIRT-001-RED-M",
    "price": "26.99", "salePrice": null, "currency": "PKR",
    "attributes": { "color": "Red", "size": "M" }, "status": "ACTIVE",
    "images": [], "inventory": { "quantityAvailable": 10, "quantityReserved": 0, "version": 0 },
    "createdAt": "...", "updatedAt": "..."
  }
}

// 409 for a duplicate variant sku (globally unique, same rule as Product.sku)
{ "error": { "message": "A variant with this SKU already exists" } }

// 400 on create, or on update if both are present, when salePrice isn't less than price
// -- same rule and message as Product above

// DELETE /api/v1/products/:id/variants/:variantId  (archive, like Product)
// DELETE /api/v1/products/:id/variants/:variantId/permanent  (hard delete, gated on ARCHIVED)
// 409 attempting the permanent route before archiving, or if the variant has order history
{ "error": { "message": "Variant must be archived before it can be deleted" } }

// GET/PATCH /api/v1/products/:id/variants/:variantId/inventory
// -- same shape and optimistic-concurrency rules as Product's own /inventory above,
// but scoped to this variant's own Inventory row, independent of the product's
```

A variant's own `sku`/`price`/`salePrice`/`currency`/`inventory` are fully
independent of its product's -- no inheritance or fallback. `attributes`
is a flat string-to-string map (e.g. `{"color":"Red","size":"M"}`), 1-10
entries, validated by `productVariantAttributesSchema`
(`packages/validation`). Adding an image with a `variantId` in the body
(`POST/PATCH /products/:id/images[/:imageId]`) tags it to that variant
instead of the product's general gallery; the `variantId` must belong to
the same product or the request is `404`.

### Inventory

```json
// GET /api/v1/products/:id/inventory  (ADMIN/SUPER_ADMIN)
{ "data": { "quantityAvailable": 100, "quantityReserved": 0, "version": 0 } }

// PATCH /api/v1/products/:id/inventory
{ "quantityAvailable": 95, "version": 0 }

// 200 (version incremented)
{ "data": { "quantityAvailable": 95, "quantityReserved": 0, "version": 1 } }

// 409 if `version` no longer matches the stored row (someone else updated it first)
{ "error": { "message": "Inventory was updated by another request -- refetch and retry with the current version" } }
```

`version` is required on every adjustment — this is optimistic concurrency,
not an audit field; see `docs/architecture.md`'s "Product catalog:
visibility and concurrency".

### Cart

No cart id in any URL — every route resolves "whose cart" from either the
authenticated caller or a guest cart token the backend issues on the first
`POST /cart/items` a guest makes. See `docs/architecture.md`'s "Cart:
identity, pricing, and merge on login" for the full design.

The guest token's transport follows the same per-platform split as auth
(`X-Client-Platform`):

- **Web** (default): an httpOnly `guest_cart_token` cookie. It is never put
  in a response body.
- **Mobile** (`X-Client-Platform: mobile`, no cookie jar): every cart
  response for a guest includes `"guestCartToken": "..."`; the app stores it
  and sends it back as the `X-Guest-Cart-Token` request header on cart
  routes and on `/auth/login` / `/auth/register` (to merge the guest cart).
  A signed-in cart never carries `guestCartToken`.

```json
// POST /api/v1/cart/items  (works with or without a session)
// variantId is optional -- pins this line to one specific variant of the product
{ "productId": "01a0...", "variantId": "01a1...", "quantity": 2 }

// 201 -- Set-Cookie: guest_cart_token=... (first time only, guests only)
{
  "data": {
    "id": "...",
    "items": [
      {
        "productId": "01a0...",
        "product": { "id": "01a0...", "name": "Classic Tee", "slug": "classic-tee",
                     "price": "24.99", "salePrice": "19.99", "currency": "PKR",
                     "status": "ACTIVE", "image": "https://cdn.example.com/tee.jpg" },
        "variantId": "01a1...",
        "variant": { "id": "01a1...", "sku": "TSHIRT-001-RED-M",
                     "attributes": { "color": "Red", "size": "M" },
                     "price": "26.99", "salePrice": null, "status": "ACTIVE" },
        "quantity": 2,
        "unitPrice": "26.99",
        "lineTotal": "53.98"
      }
    ],
    "subtotal": "53.98",
    "shippingFee": "250.00",
    "total": "303.98",
    "freeShippingThreshold": "5000.00",
    "currency": "PKR"
  }
}

// GET /api/v1/cart with no cart yet (no cookie, or a cookie matching nothing)
{ "data": { "id": null, "items": [], "subtotal": "0.00", "shippingFee": "0.00",
            "total": "0.00", "freeShippingThreshold": "5000.00", "currency": "PKR" } }
```

`shippingFee`/`total` are what checkout would charge right now, from the
checkout settings: the delivery fee below `freeShippingThreshold` (always,
when that's `null`), nothing at or above it, and nothing on an empty cart.

`unitPrice` is `variant?.salePrice ?? variant?.price ?? product.salePrice
?? product.price` **at read time** — a cart always reflects the current
price, never a snapshot (only a future `Order` snapshots price; see
`docs/database.md`). `variantId`/`variant` are `null` for a plain
(no-variant) line. `400` if `quantity` exceeds the selected variant's (or,
with no `variantId`, the product's) current `quantityAvailable`; `404` if
`variantId` doesn't belong to the product, or (from `PATCH`/`DELETE` on
`:productId`, optionally with `?variantId=`) if that exact line isn't in
the cart. Logging in or registering with a guest cart token present
(cookie, or `X-Guest-Cart-Token` on mobile) merges its items (`variantId`
included) into the account's cart and clears the cookie — see
`docs/architecture.md`.

### Order

`GET /orders` and `GET /orders/:id` are role-aware, the same "one endpoint,
authorization differs by caller" pattern as the catalog: a `CUSTOMER`
caller only ever sees their own orders (a mismatched owner on `:id`
returns `404`, not `403`, to avoid confirming the order exists); an
`ADMIN`/`SUPER_ADMIN` caller sees every order, and may pass `?userId=...`
to scope the list to one customer (viewing a customer's order history).
Status updates are a separate, admin-only route. See
`docs/architecture.md`'s "Orders: checkout, price snapshots, and the one
intentional exception" for the full design, including why checkout is one
database transaction.

**Guests.** Checkout needs no account: a guest's cart comes from their
guest cart token (cookie, or `X-Guest-Cart-Token` on mobile) and they must
send `email`. The response then carries `accessToken` — the only way back
to that order, sent as `?token=` on `GET /orders/:id` and
`PATCH /orders/:id/cancel`. Only its SHA-256 is stored, so it can't be
shown again. A wrong token is a `404`; no session and no token is a `401`.
A signed-in customer's order uses the account's email (any `email` in the
body is ignored) and never gets a token.

```json
// POST /api/v1/orders/checkout  (with or without a session)
{
  "email": "ayesha@example.com",            // guests only
  "paymentMethod": "CASH_ON_DELIVERY",       // optional; the only method today
  "shippingAddress": {
    "recipientName": "Ayesha Khan", "phone": "300 1234567",
    "line1": "House 12, Street 4, Gulberg III", "line2": "Near Liberty Market",
    "city": "Lahore", "state": "Punjab", "postalCode": "54000"
  },
  "billingAddress": {                        // optional; left out = same as delivery
    "recipientName": "Khan Traders", "line1": "Office 5, Blue Area",
    "city": "Islamabad", "state": "Islamabad Capital Territory", "postalCode": "44000"
  }
}

// 201
{
  "data": {
    "id": "...", "status": "PLACED",
    "paymentMethod": "CASH_ON_DELIVERY", "paymentStatus": "UNPAID",
    "items": [
      { "productId": "01a0...", "productName": "Classic Tee", "productSku": "TSHIRT-001",
        "variantId": "01a1...", "variantSku": "TSHIRT-001-RED-M",
        "variantAttributes": { "color": "Red", "size": "M" },
        "unitPrice": "26.99", "quantity": 2, "lineTotal": "53.98" }
    ],
    "subtotal": "53.98", "shippingFee": "250.00", "total": "303.98", "currency": "PKR",
    "email": "ayesha@example.com", "isGuest": true,
    "shippingAddress": { "recipientName": "Ayesha Khan", "line1": "House 12, Street 4, Gulberg III",
                          "line2": "Near Liberty Market", "city": "Lahore", "state": "Punjab",
                          "postalCode": "54000", "country": "PK", "phone": "+923001234567" },
    "billingAddress": { "recipientName": "Khan Traders", "line1": "Office 5, Blue Area",
                         "line2": null, "city": "Islamabad",
                         "state": "Islamabad Capital Territory", "postalCode": "44000",
                         "country": "PK", "phone": null },   // null when billing goes to the delivery address
    "createdAt": "...", "updatedAt": "...",
    "accessToken": "9f2c..."                 // guests only, this response only
  }
}

// PATCH /api/v1/orders/:id/cancel[?token=...]  (while PLACED or CONFIRMED)
// 200 -- same shape, "status": "CANCELLED", stock restored
// 403 once shipped
{ "error": { "message": "Only an order that hasn't shipped yet can be cancelled" } }

// PATCH /api/v1/orders/:id/status  (ADMIN/SUPER_ADMIN)
{ "status": "CONFIRMED" }

// 200 -- same shape, with the new status
// 409 for a move that isn't allowed from the current status
{ "error": { "message": "Can't move an order from \"PLACED\" to \"SHIPPED\" -- it can go to \"CONFIRMED\" or \"CANCELLED\"" } }
```

**Address.** Delivery is within Pakistan only. `phone` is required and must
be a Pakistani mobile number in any common spelling (`300 1234567` — what
the store's checkout sends after its fixed `+92` — `0300 1234567`,
`+92 300 1234567`, `0092-300-1234567`); it's stored internationally, as
`+923001234567`.
`state` is one of the provinces/territories in `PAKISTAN_PROVINCES`
(`@kiranabar/validation`). `postalCode` is optional (5 digits when given),
`line2` optional, and `country` defaults to — and must be — `"PK"`.
`billingAddress` follows the same rules, except `phone` is optional (blank
is dropped; the order then has `"phone": null`); leave it out when
the bill goes to the delivery address (the order then has
`"billingAddress": null`). Orders
placed before these rules may still have another country or a `null`
phone.

**Money.** `unitPrice`/`lineTotal`/`subtotal`/`shippingFee`/`total` are
snapshotted at checkout — unlike cart's live-computed prices, they never
change after the order is placed, even if the product's price or the
delivery fee changes later. `variantId`/`variantSku`/`variantAttributes`
are `null` for a line that wasn't pinned to a variant; when present, they're
a snapshot too, same principle as `productName`/`productSku`.

**Errors.** `400` for an empty cart, a guest without `email`, a cart item
whose product (or selected variant) is no longer `ACTIVE`/in stock, or a
`total` above the cash-on-delivery limit (`"Cash on delivery is available
on orders up to Rs 50,000. Please remove some items."` — the cart and stock
are left untouched); `409` if another request changed the relevant
inventory row between the cart read and the checkout transaction (the same
optimistic-concurrency conflict `PATCH /products/:id/inventory` or
`.../variants/:variantId/inventory` can return); `403` cancelling an order
that has shipped; `404` for a missing order, one owned by a different
caller when the requester isn't staff, or a wrong token.

`GET /api/v1/orders` accepts `page`/`pageSize` like any other list
endpoint, an optional `status`, plus an admin-only `userId` (ignored for a
non-staff caller — their own id is always forced), and returns
`PaginatedResult<Order>`, newest first.

**Status and payment.** Delivery status and payment status are separate,
because a cash-on-delivery order ships before it's paid:

| From        | Staff may move it to     | Notes                                                       |
| ----------- | ------------------------ | ----------------------------------------------------------- |
| `PLACED`    | `CONFIRMED`, `CANCELLED` | Confirm usually means "phoned the customer"                 |
| `CONFIRMED` | `SHIPPED`, `CANCELLED`   |                                                             |
| `SHIPPED`   | `DELIVERED`, `RETURNED`  | `DELIVERED` sets `paymentStatus` to `PAID` (cash collected) |
| `DELIVERED` | —                        |                                                             |
| `CANCELLED` | —                        | Stock was put back                                          |
| `RETURNED`  | —                        | Refused or sent back; stock was put back, still `UNPAID`    |

`PLACED` is never a target. A status update that races another change to
the same order (a concurrent cancel, or another admin's update) returns
`409` — refetch the order and retry — rather than overwriting the newer
status or restocking twice.

### Tracking an order

```json
// POST /api/v1/orders/track  (public -- no account, no link needed)
{ "reference": "#1A2B3C4D", "phone": "0300 1234567" }

// 200
{
  "data": {
    "reference": "#1A2B3C4D", "status": "SHIPPED",
    "paymentMethod": "CASH_ON_DELIVERY", "paymentStatus": "UNPAID",
    "items": [{ "productName": "Steel Pot", "variantAttributes": null, "quantity": 2 }],
    "total": "4150.00", "refundedTotal": "0.00", "currency": "PKR", "city": "Lahore",
    "createdAt": "...", "updatedAt": "..."
  }
}

// 404 -- the same answer whether the number or the mobile doesn't match
{ "error": { "message": "We couldn't find an order with that number and mobile number." } }
```

`reference` is the order number shoppers see: the last 8 hex digits of the
order's id, in any case, with or without `#` or spaces. `phone` is any
spelling of the order's mobile number (normalized like checkout's). Both
must match. The response deliberately leaves out the address, email and
phone, so knowing an order number reveals nothing personal; `refundedTotal`
is the amount paid back so far, without how or to which account. It's a `POST`
so the phone number never appears in a URL or access log.

### Checkout settings

```json
// GET /api/v1/settings/checkout  (public)
{ "data": { "shippingFee": "250.00", "freeShippingThreshold": "5000.00",
            "cashOnDeliveryLimit": null } }

// PUT /api/v1/settings/checkout  (ADMIN/SUPER_ADMIN) -- all three fields
{ "shippingFee": "250", "freeShippingThreshold": "5000", "cashOnDeliveryLimit": "" }
```

Amounts are decimal strings in the store currency. A blank or `null`
`freeShippingThreshold` means delivery is never free; a blank or `null`
`cashOnDeliveryLimit` means no limit (a limit of `0` is rejected — it would
refuse every order). Until staff save them, delivery is a Rs 300 flat
rate on every order (no free-delivery amount) and there's no limit.

Every future entry in this table must trace back to an item in
`docs/requirements.md`. Do not add a row here to describe a hoped-for or assumed
endpoint — add it once the endpoint is actually implemented.

Staff product lists also carry `stock: { available, level: "OK" | "LOW" | "OUT" }` per product, against `CheckoutSettings.lowStockThreshold`, and accept `?stock=low` (on-sale products at or below it; a variant counts on its own). Shoppers get neither.

`GET /users` (`ADMIN`, `SUPER_ADMIN`) also takes `?search=` (any part of an email, case-insensitive; a phone-looking search also matches accounts with an order to that number, by its last 10 digits) and `?role=`.

`PATCH /users/:id/role` (`SUPER_ADMIN`) refuses with `409` a change to your own role, or one that would leave no Super admin; the check and the change run in one serializable transaction, so two concurrent demotions can't both pass (the loser gets `409`, "Someone else just changed roles"). Roles are read from the database on each request, so a change takes effect on the person's next request.

`GET /emails` (`ADMIN`, `SUPER_ADMIN`): the email log, newest first, `?status=SENT|SAVED|FAILED|NOT_SENT` (SAVED: written to a file by `EMAIL_PROVIDER=log`, not sent), `?orderId=`; entries `{ id, to, subject, kind, orderId, status, error, createdAt }`. `GET /emails/:id` adds `html` and `text` (guest tokens hidden).

`GET /settings/contact` (public): the store's contact details `{ phone, whatsapp, email, location, hours }` (numbers as `+92XXXXXXXXXX`). `PUT /settings/contact` (`ADMIN`, `SUPER_ADMIN`) replaces them, validated by `storeContactSchema` (Pakistani mobile numbers, a real email, location and hours 1–120 characters).
