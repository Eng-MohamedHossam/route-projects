# API_MAP.md — Route E-Commerce API Audit

> **Audit date:** 2026-11-27
> **Base URL:** `https://ecommerce.routemisr.com`
> **Documentation:** <https://documenter.getpostman.com/view/5709532/2s93JqTRWN>
> **Status:** Phase 0 complete. All endpoints below were inspected in the published Postman collection and exercised against the live API unless marked otherwise.

---

## 1. Global conventions

### Authentication

The API does **not** use `Authorization: Bearer`. Protected endpoints expect a custom header:

```http
token: <jwt>
```

- Tokens are returned by `signup`, `signin`, and `changeMyPassword`.
- The JWT payload contains `{ id, name, role, iat, exp }`.
- Observed token lifetime: **90 days** (`exp - iat = 90 days`).
- Missing/invalid token responses are HTTP `401`:
  - `{ "statusMsg": "fail", "message": "You are not logged in. Please login again" }`
  - `{ "statusMsg": "fail", "message": "Invalid Token. please login again" }`

### Response envelopes

| Kind | Shape |
| --- | --- |
| Paginated list | `{ results: number, metadata: { currentPage, numberOfPages, limit, nextPage?, prevPage? }, data: T[] }` |
| Single resource | `{ data: T }` |
| Mutation success | `{ status: "success", message: string, ... }` |
| Validation error (`400`) | `{ message: "fail", errors: { value, msg, param, location } }` |
| Business/auth error | `{ statusMsg: "fail", message: string }` |
| Some auth mutations | `{ message: "success", user: {...}, token }` (no `status`) |

### Pagination and limits

- `page` and `limit` query parameters.
- **Maximum accepted `limit` is 50.** `limit=100` silently returns 50 items.
- To load a full collection, request pages with `limit=50` until `metadata.nextPage` is absent.
- `nextPage` is omitted on the last page; `prevPage` is omitted on the first page.
- Requesting a page beyond the end returns `200` with `data: []` and `prevPage` set.

### Data notes

- Product `imageCover`, category `image`, and brand `image` are absolute URLs.
- Wishlist product `images[]` may contain **relative** filenames; always use `imageCover` for cards.
- Product detail (`GET /products/:id`) embeds up to all reviews in `data.reviews[]` (observed 60), so it is a heavier payload (~16 KB).
- IDs are MongoDB ObjectIds in `_id`; products also expose `id` equal to `_id`.
- Prices are numbers in EGP.
- Order pricing observed: `taxPrice = 20` (flat), `shippingPrice = 100` (flat), `totalOrderPrice = cartPrice + 20 + 100`. The order response is authoritative; the UI must display server values.

---

## 2. Endpoint map

Legend: **Implemented** = used by the app through an explicit BFF route or a
server-side helper. **Not used** = intentionally excluded (with reason).
**Implemented (UI not exposed)** = endpoint exists in the BFF but the assignment
does not require a UI. Statuses reflect the final Phase 8 state.

### 2.1 Categories

| # | Feature | Method | Path | Auth | Parameters | Body | Response | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | List categories | GET | `/api/v1/categories` | No | `limit`, `page`, `keyword` | — | Paginated `Category[]` (10 total) | **Implemented** via `/api/categories` |
| 2 | Category details | GET | `/api/v1/categories/:id` | No | — | — | `{ data: Category }` | **Implemented** via `/api/categories/:id` |
| 3 | List subcategories | GET | `/api/v1/subcategories` | No | `limit`, `page` | — | Paginated `Subcategory[]` (60 total) | **Implemented** via `/api/subcategories` |
| 4 | Subcategory details | GET | `/api/v1/subcategories/:id` | No | — | — | `{ data: Subcategory }` | **Not used** — no standalone detail route |
| 5 | Subcategories of a category | GET | `/api/v1/categories/:id/subcategories` | No | — | — | Paginated `Subcategory[]` | **Implemented** via `/api/categories/:id/subcategories` |

`Category`: `_id, name, slug, image, createdAt, updatedAt`.
`Subcategory`: `_id, name, slug, category (category id), createdAt, updatedAt`.

### 2.2 Brands

| # | Feature | Method | Path | Auth | Parameters | Body | Response | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 6 | List brands | GET | `/api/v1/brands` | No | `limit`, `page`, `keyword` | — | Paginated `Brand[]` (54 total) | **Implemented** via `/api/brands` |
| 7 | Brand details | GET | `/api/v1/brands/:id` | No | — | — | `{ data: Brand }` | **Implemented** via `/api/brands/:id` |

`Brand`: `_id, name, slug, image, createdAt, updatedAt`.

### 2.3 Products

| # | Feature | Method | Path | Auth | Parameters | Body | Response | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 8 | List / filter / sort products | GET | `/api/v1/products` | No | `limit`, `page`, `sort`, `fields`, `keyword`, `brand`, `category`, `category[in]` (repeatable), `subcategory`, `price[gte]`, `price[lte]`, `ratingsAverage[gte]` | — | Paginated `Product[]` (56 total) | **Implemented** via `/api/products` and cached server helpers |
| 9 | Product details | GET | `/api/v1/products/:id` | No | — | — | `{ data: Product & { reviews: PopulatedReview[] } }` | **Implemented** via `/api/products/:id` |

Verified filters/sorts:

- `brand=<id>` ✅
- `category=<id>` ✅ and `category[in]=<id>&category[in]=<id>` ✅
- `subcategory=<id>` ✅ (returned the same 11 products in the tested case)
- `price[gte]` / `price[lte]` ✅
- `ratingsAverage[gte]` ✅
- `sort=price`, `sort=-price`, `sort=title`, `sort=-sold`, `sort=-createdAt` ✅
- `fields=title,price,imageCover` ✅
- **`keyword=<anything>` ❌ always returns `results: 0`.** Verified with `Woman`, `woman`, `Shawl`, `Shirt`, `cotton`, `a`, and empty. Also `search`, `q`, and `title` parameters are ignored. See §4.1.

`Product`: `sold, images[], subcategory[], ratingsQuantity, _id, title, slug, description, quantity, price, imageCover, category, brand, ratingsAverage, createdAt, updatedAt, __v, id`.
`ProductDetail` adds `reviews[]`.

### 2.4 Authentication

| # | Feature | Method | Path | Auth | Parameters | Body | Response | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 10 | Register | POST | `/api/v1/auth/signup` | No | — | `{ name, email, password, rePassword, phone }` | `201 { message: "success", user: { name, email, role }, token }` | **Implemented** via `/api/auth/register` |
| 11 | Login | POST | `/api/v1/auth/signin` | No | — | `{ email, password }` | `200 { message: "success", user, token }` | **Implemented** via `/api/auth/login` |
| 12 | Forgot password | POST | `/api/v1/auth/forgotPasswords` | No | — | `{ email }` | `200 { statusMsg: "success", message: "Reset code sent to your email" }` | **Implemented** via `/api/auth/forgot-password` |
| 13 | Verify reset code | POST | `/api/v1/auth/verifyResetCode` | No | — | `{ resetCode }` | Success (documented; not live-verified — no inbox access). Error `400 { statusMsg, message: "Reset code is invalid or has expired" }` | **Implemented** via `/api/auth/verify-reset-code`; success step manual |
| 14 | Reset password | PUT | `/api/v1/auth/resetPassword` | No | — | `{ email, newPassword }` | Success (documented; not live-verified). Error `400 { message: "reset code not verified" }` | **Implemented** via `/api/auth/reset-password`; success step manual |
| 15 | Change password (logged in) | PUT | `/api/v1/users/changeMyPassword` | Yes | — | `{ currentPassword, password, rePassword }` | `200 { message: "success", user, token }` — **returns a new token** | **Implemented** via `/api/auth/change-password` |
| 16 | Verify token / session | GET | `/api/v1/auth/verifyToken` | Yes | — | — | `200 { message: "verified", decoded: { id, name, role, iat, exp } }` | **Implemented** via `/api/auth/session` and every protected request |
| 17 | Update profile | PUT | `/api/v1/users/updateMe/` | Yes | — | `{ name?, email?, phone? }` | `200 { message: "success", user: { name, email, role } }` | **Implemented** via `/api/account` |
| 18 | List all users | GET | `/api/v1/users` | (not clearly protected) | `limit`, `keyword` | — | Paginated users | **Not used** — admin-scope, unnecessary, privacy risk |

Auth behaviour verified:

- Duplicate signup → `409 { statusMsg: "fail", message: "Account Already Exists" }`.
- Wrong password → `401 { statusMsg: "fail", message: "Incorrect email or password" }`.
- `changeMyPassword` invalidates nothing client-side but issues a new token; the BFF must replace the cookie.
- **`updateMe` bug:** sending the user's current email returns `400 E-mail already in use`. Sending only `{ name, phone }` succeeds. The BFF will omit unchanged email.
- There is **no `GET /users/profile` endpoint**. Session user data comes from `verifyToken` (`id`, `name`, `role`) plus the login/signup response. The BFF stores `{ id, name, email, role }` in a small HttpOnly metadata cookie.

### 2.5 Wishlist

| # | Feature | Method | Path | Auth | Parameters | Body | Response | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 19 | Add product | POST | `/api/v1/wishlist` | Yes | — | `{ productId }` | `{ status, message, data: string[] }` | **Implemented** via `/api/wishlist` |
| 20 | Remove product | DELETE | `/api/v1/wishlist/:productId` | Yes | — | — | `{ status, message, data: string[] }` | **Implemented** via `/api/wishlist/:productId` |
| 21 | Get wishlist | GET | `/api/v1/wishlist` | Yes | — | — | `{ status, count, data: Product[] }` | **Implemented** via `/api/wishlist` |

Verified live on 2026-12-02:

- Add/remove mutations return the resulting wishlist **product IDs** in `data`, not product objects, and do not return `count`. `GET /wishlist` must be used to obtain full product objects and the authoritative count.
- Duplicate adds are idempotent (`data` still contains one copy); removing a non-present item is safe; empty wishlist returns `count: 0, data: []`.
- Malformed product IDs produce an upstream `500` CastError; the BFF validates ObjectIds before calling upstream.

### 2.6 Addresses

| # | Feature | Method | Path | Auth | Parameters | Body | Response | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 22 | Add address | POST | `/api/v1/addresses` | Yes | — | `{ name, details, phone, city }` | `200 { status, message, data: Address[] }` | **Used via BFF** `/api/addresses` |
| 23 | Remove address | DELETE | `/api/v1/addresses/:id` | Yes | — | — | `200 { status, message, data: Address[] }` | **Used via BFF** `/api/addresses/:id` |
| 24 | Get specific address | GET | `/api/v1/addresses/:id` | Yes | — | — | `{ data: Address }` | **Not used** — list is sufficient |
| 25 | Get all addresses | GET | `/api/v1/addresses` | Yes | — | — | `{ results, status, data: Address[] }` | **Used via BFF** `/api/addresses` |

`Address`: `_id, name, details, phone, city`. There is **no update-address endpoint**.

Verified on 2026-12-07 with disposable accounts:

- `POST` returns `200` (not `201`) with the **full updated list** in `data`; there is no `results` key.
- The upstream performs **no validation**. `{}` and invalid fields return `200` and create blank/partial addresses, so the BFF schema is the only real gate.
- `DELETE` is owner-scoped: another user's id returns `200 "Address removed successfully"` but deletes nothing from the owner's list. A valid-but-nonexistent id is also a `200` no-op.
- A malformed id returns `500` with a raw Mongoose `CastError`. The BFF validates a 24-hex ObjectId before calling upstream.
- List reads are session-scoped; a second account does not see the first account's addresses.

### 2.7 Cart v2 (selected version)

| # | Feature | Method | Path | Auth | Parameters | Body | Response | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 26 | Add product | POST | `/api/v2/cart` | Yes | — | `{ productId }` | `{ status, message, numOfCartItems, cartId, data: Cart }` | **Implemented** via `/api/cart` |
| 27 | Get cart | GET | `/api/v2/cart` | Yes | — | — | Same envelope | **Implemented** via `/api/cart` |
| 28 | Update quantity | PUT | `/api/v2/cart/:productId` | Yes | — | `{ count }` | Same envelope | **Implemented** via `/api/cart/:productId` |
| 29 | Remove product | DELETE | `/api/v2/cart/:productId` | Yes | — | — | Same envelope | **Implemented** via `/api/cart/:productId` |
| 30 | Clear cart | DELETE | `/api/v2/cart` | Yes | — | — | `{ status, message, numOfCartItems: 0, cartId: null, data: { products: [], totalCartPrice: 0 } }` | **Implemented** via `/api/cart` |
| 31 | Apply coupon | PUT | `/api/v2/cart/applyCoupon` | Yes | — | `{ couponName }` | Cart envelope, or `400 { statusMsg, message: "Coupon is invalid or has expired" }` | **Not used** — no valid coupon is documented; UI would be a dead end |

`Cart`: `{ _id, cartOwner, products: CartItem[], createdAt, updatedAt, __v, totalCartPrice }`.
`CartItem`: `{ count, _id, product: CartProduct, price }`.
`CartProduct`: `_id, title, slug, quantity, imageCover, category, brand, subcategory, ratingsAverage, id`.

Verified live on 2026-12-02:

- Empty `GET /v2/cart` returns `200` with `numOfCartItems: 0`, `cartId: null`, `products: []`, and `totalCartPrice: 0`.
- `numOfCartItems` counts **distinct product lines**, not total units. Adding the same product twice produces `count: 2` but `numOfCartItems: 1`.
- `CartItem.price` is the **unit price**. `totalCartPrice` equals the sum of `price * count` across lines.
- A duplicate add increments the existing line’s `count`; it does not create a second line.
- `PUT` with `count: 0` removes the line. The upstream also accepts string counts (`"3"`), fractional counts (`2.5`), and `null`; the BFF rejects non-integer/non-positive values.
- The upstream **does not enforce stock** on add or quantity update. A quantity of `999999` was accepted for a product whose available stock was `220`; the total scaled accordingly.
- The upstream **does not validate ObjectIds defensively**. A missing product ID returns `404`; a malformed ID returns an upstream `500` CastError. The BFF validates the 24-hex ObjectId first.
- Removing a non-present item returns `200` with the unchanged cart. Clearing an already-empty cart also returns `200`.

### 2.8 Cart v1 (not used)

| # | Feature | Method | Path | Auth | Body | Status |
| --- | --- | --- | --- | --- | --- | --- |
| 32 | Add product | POST | `/api/v1/cart` | Yes | `{ productId }` | **Not used** — v2 supersedes it |
| 33 | Update quantity | PUT | `/api/v1/cart/:productId` | Yes | `{ count }` | **Not used** |
| 34 | Get cart | GET | `/api/v1/cart` | Yes | — | **Not used** (verified it returns the same v2 cart) |
| 35 | Remove product | DELETE | `/api/v1/cart/:productId` | Yes | — | **Not used** |
| 36 | Clear cart | DELETE | `/api/v1/cart` | Yes | — | **Not used** |

**Decision:** use **Cart v2** for the complete workflow. It exposes the same cart document plus the coupon endpoint, and the v2 cash-order endpoint accepts the v2 cart id. The v1 checkout-session endpoint also accepts the v2 cart id (verified), so v2 cart + v1 checkout session is a valid combination.

### 2.9 Reviews

| # | Feature | Method | Path | Auth | Parameters | Body | Response | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 37 | Create review for product | POST | `/api/v1/products/:productId/reviews` | Yes | — | `{ review, rating }` | `201 { data: Review }` | **Implemented (UI not exposed)** via `/api/products/:id/reviews`; the assignment does not require review submission |
| 38 | Get reviews for product | GET | `/api/v1/products/:productId/reviews` | No | `limit`, `page` | — | Paginated `Review[]` (user populated) | **Implemented** via `/api/products/:id/reviews`; product detail reads reviews |
| 39 | Get all reviews | GET | `/api/v1/reviews` | No | `limit`, `page` | — | Paginated `Review[]` | **Not used** — product-scoped reviews are sufficient |
| 40 | Get review by id | GET | `/api/v1/reviews/:id` | No | — | — | `{ data: Review }` | **Not used** |
| 41 | Update review (owner) | PUT | `/api/v1/reviews/:id` | Yes | — | `{ review, rating }` | `{ data: Review }` | **Not used** — out of required scope |
| 42 | Delete review (owner/admin) | DELETE | `/api/v1/reviews/:id` | Yes | — | — | `204` | **Not used** — out of required scope |

`Review` (created): `_id, review, rating, product, user (id), createdAt, updatedAt, __v`.
`Review` (listed): same but `user` is populated as `{ _id, name }`.

### 2.10 Orders and payments

| # | Feature | Method | Path | Auth | Parameters | Body | Response | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 43 | Create cash order from v2 cart | POST | `/api/v2/orders/:cartId` | Yes | — | `{ shippingAddress: { details, phone, city, postalCode? } }` | `201 { status, message, user, pricing, data: Order }` | **Used via BFF** `/api/checkout/cash` |
| 44 | Create cash order (v1) | POST | `/api/v1/orders/:cartId` | Yes | — | `{ shippingAddress }` | Order | **Not used** — v2 is consistent with the cart version |
| 45 | Get all orders | GET | `/api/v1/orders` | Yes (but over-permissive) | `limit`, `page` | — | Paginated **all users'** orders (observed 11,505) | **Not used** — privacy/security; never expose |
| 46 | Get user orders | GET | `/api/v1/orders/user/:userId` | **None observed** | — | — | `Order[]` (bare array) | **Used via BFF** `/api/orders`, ownership-filtered and session-scoped |
| 47 | Create checkout session (online payment) | POST | `/api/v1/orders/checkout-session/:cartId?url=<origin>` | Yes | `url` (origin) | `{ shippingAddress }` | `{ status, session: { url, success_url, cancel_url } }` | **Used via BFF** `/api/checkout/session` |

Additional verified endpoints not in the published collection:

| Feature | Method | Path | Auth | Response | Status |
| --- | --- | --- | --- | --- | --- |
| Get order by id | GET | `/api/v1/orders/:orderId` | Yes (but **no ownership check**) | `{ data: Order }` | **Not used directly** — order detail reads the session-scoped list and filters by owner |

`Order`: `shippingAddress { details, phone, city, postalCode? }, taxPrice, shippingPrice, totalOrderPrice, paymentMethodType ("cash" | "card"), isPaid, isDelivered, _id, user { _id, name, email, phone }, cartItems[], createdAt, updatedAt, id (number)`.

`cartItems[]`: `{ count, _id, product: OrderProduct, price }`.

Cash order verified: `POST /api/v2/orders/:cartId` returns `201`, clears the cart, and the order appears in `GET /api/v1/orders/user/:userId`.

Online checkout verified: `POST /api/v1/orders/checkout-session/:cartId?url=http://localhost:3000` returns a Stripe Checkout URL (`cs_test_...`) with:

- `success_url = http://localhost:3000/allorders`
- `cancel_url = http://localhost:3000/cart`

The API builds those paths itself. **The app must own `/allorders` and `/cart` routes.** No order is created at session-creation time; the paid order appears after Stripe completes and the API's webhook processes it. Payment completion was **not** attempted (requires entering card details), so `isPaid: true` card-order state is documented from another user's observed public order, not from an end-to-end test.

### 2.11 FreshCart BFF (final)

All routes below derive identity from the verified `fc_token` session, send `Cache-Control: no-store`, validate same-origin on mutations, and never pass the session JWT to the browser.

Address mutations add defense in depth beyond the upstream:

- `POST` validates every field (trimmed name ≤ 60 optional, details 5–200, phone regex, city 2–60) before the upstream call.
- `DELETE` validates the id as a 24-hex ObjectId, loads the session user's list, and confirms the id belongs to it. A malformed id is `400`; a non-owned or absent id is `404`; neither reaches the upstream DELETE.
- A failed ownership lookup fails closed (`502`) rather than attempting the DELETE.

| Method | BFF path | Upstream | Response |
| --- | --- | --- | --- |
| GET | `/api/health` | `GET /v1/products?limit=1` | `{ ok, upstream }`; `503` when the upstream is unreachable; never exposes internals |
| GET | `/api/addresses` | `GET /v1/addresses` | `{ results, status, data: Address[] }` |
| POST | `/api/addresses` | `POST /v1/addresses` | `{ status, message, data: Address[] }`; BFF-validated, 8 KB cap |
| DELETE | `/api/addresses/:id` | `GET /v1/addresses`, then `DELETE /v1/addresses/:id` | `{ status, message, data: Address[] }` |
| GET | `/api/orders` | `GET /v1/orders/user/:sessionUserId` | `{ orders: Order[] }`, newest first, ownership-filtered |
| POST | `/api/checkout/cash` | `POST /v2/orders/:cartId` | `201 { order }` |
| POST | `/api/checkout/session` | `POST /v1/orders/checkout-session/:cartId?url=<canonical origin>` | `{ url, marker }` |
| POST | `/api/orders/confirmation` | `GET /v1/orders/user/:sessionUserId` | `{ evaluation, matchedOrder, candidates }` |

`marker` is a signed v2 envelope:
`{ version: 2, createdAt, sequence, attempts: [{ startedAt, clock: "upstream" |
"app", fingerprint, itemCount, subtotal, issuedAt }], signature }`. Every
attempt field and `issuedAt` is generated by the BFF. `signature` is
HMAC-SHA256 over a canonical payload that includes the authenticated user id,
the envelope `createdAt`/`sequence`, and every attempt in order. The signing key
is the dedicated server-only `CHECKOUT_CORRELATION_SECRET`; production fails
closed (card checkout `503`, confirmation `verification_unavailable` when no
paid-order guard applies) when it is missing or shorter than 32 characters. The
secret and signature internals are never returned or logged. At most five
attempts are retained (the earliest plus the four most recent). A genuine
submitted envelope is verified, appended, and re-signed; an invalid or stale
envelope is discarded rather than re-signed. The marker never contains a Stripe
session id or return URL. The Stripe URL is returned once for the browser
redirect and is never logged or persisted by the BFF.

`POST /api/orders/confirmation` accepts an optional signed marker. It
authenticates the session, fetches the session-scoped order list, and **first**
builds the server-controlled recent-paid candidate set (card orders with
`isPaid === true`, created within 30 minutes plus 5 minutes of clock skew). Two
or more readable recent paid orders return `ambiguous` with
`multiple_paid_orders` regardless of whether the marker is missing, rolled back,
or invalid; this condition wins over unreadable timestamps. With fewer than two
readable paid orders, a paid order with a missing/malformed/future `createdAt`
returns `unreadable_order_time`. Only after this independent guard is the marker
verified and matched. Outcomes: missing marker + one paid order →
`marker_required`; no marker + no paid order → `no_marker`; a structurally valid
but forged, wrong-user, invalid-signature, or rolled-back marker → `unconfirmed`
with `invalid_marker` or `invalid_signature`; a recent paid order outside the
latest attempt's cart/time window → `fingerprint_mismatch` or
`order_before_attempt`.
The marker can only match a candidate; it can never narrow or hide the candidate
set. The response exposes only the resulting state, the safe reason,
`shouldPoll`, and the user's own order objects. Tampered or forged markers never
return `confirmed`.

Confirmation bodies are bounded to 64 KiB and validated by a strict v2 schema
(exact keys, at most five attempts, bounded fingerprint/count/subtotal/sequence).
The byte cap is enforced while the body is read, including chunked bodies with
no `Content-Length`. An over-size body returns `413`; a structurally
invalid/legacy/extra-key shape returns `400 validation_error` before any order
lookup. A structurally valid marker with a bad signature is handled
conservatively as `unconfirmed` after the independent guard.

Validation before either mutation: JSON body, shipping address schema, a non-empty
cart, valid counts/prices, and `count <= product.quantity`. A failed preflight never
calls the upstream mutation.

Failure semantics:

- Deterministic `400/401/403/404/409/422` responses keep a known, safe code.
- Consumed/changed cart → `409 cart_changed`; over-stock cart → `409 stock_changed`.
- Duplicate in-flight request in the same process → `409 checkout_in_progress`.
  COD and card-session creation share one per-user lock.
- Timeout, network error, `5xx`, or an unreadable success body →
  `502 session_outcome_unknown` or `502 order_outcome_unknown`. The UI must never
  claim the operation failed or that the user was not charged. These ambiguous
  outcomes retain the lock until its TTL expires; the upstream operation may
  still have completed.
- Checkout routes use a hard 45-second total deadline, shorter than the 60-second
  lock TTL. When the deadline fires, the upstream call is aborted and the outcome
  is treated as unknown.

---

## 3. TypeScript type sources

All types will be derived from the verified shapes above and placed in `src/types/api.ts`:

- `Product`, `ProductDetail`, `ProductReview`
- `Category`, `Subcategory`, `Brand`
- `Cart`, `CartItem`, `CartProduct`
- `WishlistResponse`
- `Address`
- `Order`, `OrderItem`, `OrderPricing`, `ShippingAddress`
- `Review`, `PopulatedReview`
- `AuthUser`, `SessionUser`, `AuthResponse`
- `ApiListResponse<T>`, `ApiDataResponse<T>`, `ApiError`

No invented properties. Optional fields are marked optional only where the API omits them (`nextPage`, `prevPage`, `postalCode`, `id` on orders).

---

## 4. Limitations and workarounds

### 4.1 Product keyword search is non-functional

`GET /api/v1/products?keyword=...` always returns `results: 0`, for every tested term, including exact substrings of real titles. The documented `search`/`q`/`title` variants are ignored too.

**Workaround (legitimate, no mock data):** the BFF `/api/products` route detects `keyword` and performs a server-side search over the **real** catalog:

1. Fetch the full catalog from the real API (`limit=50`, pages 1–2; 56 products).
2. Filter locally on normalized `title`, `description`, `category.name`, `brand.name`, and subcategory names.
3. Apply the same brand/category/price filters and sort order.
4. Paginate the filtered array and return the API-compatible envelope.

The UI labels this as search over the store catalog. No fake products or fake results are introduced. The limitation is recorded in `PROJECT_STATUS.md`.

### 4.2 Order endpoints are over-permissive

- `GET /api/v1/orders/user/:userId` returned another user's full order history **without any token**.
- `GET /api/v1/orders/:orderId` requires a token but returned another user's order when called with a valid token.
- `GET /api/v1/orders` returns every order in the store to a normal user.

**Mitigation:** the BFF never accepts a user id or trusts the API's authorization for orders.

- `/api/orders` derives the user id from the verified JWT (`verifyToken`) and calls `/orders/user/:id`.
- Order detail by id is **not implemented**. It is planned for Phase 7 through the BFF with the same ownership verification (`order.user._id` must match the session user; mismatch → `404`).
- The all-orders endpoint is never called.

### 4.3 Profile data is split across endpoints

There is no profile endpoint. `verifyToken` returns `{ id, name, role }`; login/signup returns `{ name, email, role }`. The BFF stores a small HttpOnly `fc_user` cookie with `{ id, name, email, role }` and refreshes it on login, signup, profile update, and password change. The JWT itself stays in a separate HttpOnly cookie and is never sent to the browser.

### 4.4 `updateMe` rejects an unchanged email

Sending the current email returns `400 E-mail already in use`. The BFF only sends `email` when it differs from the session email. Name/phone updates work normally.

### 4.5 Online payment lifecycle

- Checkout session creation does not create an order.
- Success/cancel URLs are fixed by the API to `<origin>/allorders` and `<origin>/cart`.
  The BFF validates both against the canonical `APP_URL` before returning the Stripe URL.
- The success page cannot know the payment succeeded until a **card order with
  `isPaid === true`** appears in the user's order list. A Stripe redirect alone is
  never treated as confirmation.
- Correlation is a conservative heuristic, not proof of Stripe-session identity.
  The client stores the server-issued v2 envelope `{ version, createdAt,
  sequence, attempts[], signature }` in tab-scoped `sessionStorage`. The envelope
  never contains a Stripe session id or return URL.
- The marker is client-controlled, so the BFF verifies its envelope HMAC and
  signed user id before using any attempt. Order lookup and evaluation happen
  server-side in `POST /api/orders/confirmation`; the browser never decides
  `confirmed`. States: `confirmed`, `pending`, `ambiguous`, `unconfirmed`,
  `none`.
  - The independent recent-paid guard runs first, from the complete
    session-scoped order list and the server clock. Two or more paid card orders
    in the 30-minute window (plus five minutes of skew) → `ambiguous`; no order
    is selected. Missing, rolled-back, forged, or unverifiable markers cannot
    change this result.
  - No marker + exactly one recent paid order → `unconfirmed` /
    `marker_required`; the candidate is shown but never marked confirmed.
  - No marker + no recent paid order → `none` / `no_marker`.
  - One recent paid order matching the latest attempt's fingerprint, inside
    `startedAt - 5 min … startedAt + (2 min poll + 10 min grace)`, with a
    readable `_id`, all attempts on the trusted upstream clock, → `confirmed`,
    worded as “A unique paid order matching this checkout was found.”
  - No paid order → `pending` for up to two minutes, then `unconfirmed`.
  - Unpaid card match → `pending` (webhook may be delayed).
  - Missing or unparseable `Date`, or a `Date` more than five minutes from the
    app request time → app clock; matching can never be `confirmed`.
  - Missing/malformed/future `createdAt` on a paid order, or a paid order
    without an `_id` → `unconfirmed` with `unreadable_order_time` /
    `missing_order_id`; it is never silently treated as no paid order.
  - A paid order outside the latest attempt's match horizon →
    `order_before_attempt` or `fingerprint_mismatch`.
  - Future-dated markers and future `issuedAt` values are rejected; elapsed-time
    polling is capped by the browser's monotonic clock.
  - **Boundary limitation:** the candidate set is anchored to the last 30
    minutes. A paid order from an earlier attempt that is older than that window
    is excluded, so a duplicate payment whose two paid orders straddle the
    30-minute boundary may not be detected. The window is deliberately as wide
    as the marker lifetime to reduce, not eliminate, this gap.
- End-to-end card payment, webhook behaviour, `isPaid: true` card orders, and
  post-payment cart clearing are **not verified**; no card data is entered.
- Session creation is never retried automatically. Repeated calls create independent
  payable sessions, so a retry is an explicit user decision after a warning.

### 4.6 Coupons

`applyCoupon` exists, but no valid coupon code is published. A coupon UI would be untestable and could mislead users, so it is excluded from the required scope. The cart still displays the authoritative `totalCartPrice`.

### 4.7 Images and content quality

- Some product images are duplicated across variants and some titles repeat ("Woman Shawl").
- The UI must not assume unique titles; always key by `_id`.
- Use `next/image` with remote patterns for `ecommerce.routemisr.com`; `imageCover` is always absolute.

### 4.8 No pagination on user orders

`GET /orders/user/:id` returns a bare array with no metadata. The UI paginates client-side if the list grows; currently one test account has 3 orders.

### 4.9 No order cancellation / delivery update endpoints

Orders are read-only after creation. The UI shows `isPaid` and `isDelivered` status only; it does not invent cancel actions.

### 4.10 Cart stock is not enforced upstream

The upstream cart API accepts any positive quantity, including quantities above the product’s available stock. It provides no atomic compare-and-set, reservation, or stock-reservation mechanism.

The BFF therefore performs best-effort server-side validation before cart mutations:

1. The product is looked up in the existing 5-minute cached catalogue snapshot.
2. Add-to-cart reads the current cart, finds any existing line for the product, and rejects when `existingCount >= availableStock`.
3. Quantity updates reject `count > availableStock`.
4. Sold-out, missing, or unverifiable stock is rejected. Removal and clearing remain available.

Limitations:

- Cached stock can be up to roughly five minutes stale.
- Stock can change between the BFF check and the upstream mutation.
- Two concurrent requests can both observe sufficient stock and both succeed. For example, with stock 50 and an existing count of 49, two simultaneous adds may produce 51.
- Each server process has its own snapshot, so the check is not global.
- An in-process mutex is deliberately not used: it would only serialise same-instance requests and would imply a safety guarantee the API cannot provide.
- This protection reduces accidental overselling but cannot guarantee stock correctness. Checkout and order creation must remain the authoritative stock decision point in Phase 6.

### 4.11 Address mutations have no upstream validation or ownership feedback

`POST /addresses` accepts `{}` and invalid fields and creates a blank/partial address. `DELETE /addresses/:id` reports `"Address removed successfully"` for a non-owned id without deleting it, and returns `200` for a nonexistent id. A malformed id produces a `500` CastError.

The BFF therefore:

1. Validates every POST field with `addressInputSchema` before calling upstream.
2. Validates the DELETE id as a 24-hex ObjectId (`400` otherwise).
3. Reads the session user's list and confirms the id belongs to it (`404` otherwise) before calling upstream.
4. Treats a failed ownership lookup as `502` and does not call DELETE.
5. Never treats upstream success as proof that a specific address was deleted.

No update-address or default-address endpoint exists, so the UI offers add and remove only. The ownership pre-check is not atomic: a concurrent owner delete can turn the final upstream call into a successful no-op, with the same end state (the address is gone).

---

## 5. Environment and runtime notes

- API CORS is permissive, but the app still proxies protected calls through Next.js so the token never reaches the browser.
- API base URL is server-only (`API_BASE_URL`), defaulting to `https://ecommerce.routemisr.com`.
- `APP_URL` is the canonical origin and is required in production. `NEXT_PUBLIC_APP_URL` is only a local-development fallback; production ignores it.
- Card checkout requires `CHECKOUT_CORRELATION_SECRET` of at least 32 characters. Missing or short values fail closed.
- The Route API is a shared public training API; test accounts and test orders created during the audit are not part of the repository and contain no real credentials.

---

## 6. Test modes and upstream effects

The runner is `node tests/run.mjs`. `package.json` maps the safe modes to named
scripts.

| Mode | Command | Upstream effects |
| --- | --- | --- |
| Synthetic only | `node tests/run.mjs --synthetic-only` (default `npm test`) | None. Unit suites plus mock-upstream HTTP suites. |
| Build + synthetic | `node tests/run.mjs --build --synthetic-only` | None. Forces a production build first. |
| Live, account only | `node tests/run.mjs --live-account-only` | Registers disposable accounts; auth, security, and address flows. No cart, checkout, Stripe, or COD mutations. |
| Live, full | `node tests/run.mjs` | Registers accounts, mutates cart/wishlist, creates **real COD order records**, and creates Stripe Checkout Sessions. |

Live suites use generated accounts and passwords. The upstream has no
account-deletion endpoint, so those accounts remain on the shared API. Set
`SKIP_COD_ORDERS=1` to skip COD creation while keeping the Stripe session
coverage.

---

## 7. Payment status: COD vs completed card payment

- **Cash on delivery** is verified end to end: `POST /api/v2/orders/:cartId`
  creates a real upstream order, clears the cart, and the order appears in the
  session-scoped history. This is an order record, not a financial payment.
- **Stripe Checkout session creation** is verified: the BFF returns an
  upstream-hosted `cs_test_...` URL once and never logs or persists it. No order
  is created at session-creation time.
- **Completed card payment is not verified.** There are no Stripe credentials in
  this repository, checkout is hosted upstream, and completing a payment would
  create a real upstream order. Webhook processing, `isPaid: true` card orders,
  post-payment cart clearing, and card-order address persistence remain
  unverified.
- The app never treats a Stripe redirect as proof of payment. Confirmation is
  server-evaluated from the user's own order history and only confirms a
  matching paid card order inside the bounded correlation window.

