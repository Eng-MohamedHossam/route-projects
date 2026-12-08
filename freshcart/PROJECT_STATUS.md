# PROJECT_STATUS.md

> Last updated: 2026-12-07 (Phase 8 complete)
> Project root: `freshcart/`
> Current phase: **Phase 8 — Testing and finalization (complete)**
> Next work: none — final state pending review

---

## Phase progress

| Phase | Status | Notes |
| --- | --- | --- |
| 0 — Discovery and API audit | ✅ Complete | Repo inspected; references reviewed; live API audited; docs created |
| 1 — Foundation | ✅ Complete | Scaffold, dependencies, design tokens, BFF/session helpers, verified |
| 2 — Shared layout and homepage | ✅ Complete | Storefront shell, reusable components, real-data homepage, verified |
| 3 — Catalog | ✅ Complete | Product/category/brand listing and detail routes on real API data; verified |
| 4 — Authentication screens | ✅ Complete | Login, registration, recovery, account and session-aware navigation; verified |
| 5 — Cart and wishlist | ✅ Complete | Server-authoritative stock checks, live badges, cart/wishlist pages and actions; verified |
| 6 — Checkout and payments | ✅ Complete | Review/shipping/COD/card redirect, signed server-evaluated confirmation, order history; verified within documented limits |
| 7 — Orders and account screens | ✅ Complete | Order detail, profile update, token-safe password change, and the account address book; verified |
| 8 — Testing and finalization | ✅ Complete | Documentation corrected, protected pages marked `noindex`, synthetic test default, verification re-run |

---

## Completed in Phase 0

- Inspected the existing repository. It is a multi-project collection; the new app lives in `freshcart/` without touching existing projects.
- Reviewed the available UI reference (`ecommerce-route-ashen.vercel.app`). The `freshcart-route.vercel.app` reference is a paused Vercel deployment.
- Extracted the full published Postman collection (47 documented requests + 1 verified undocumented order-detail endpoint).
- Exercised the live API with a disposable test account: catalog, auth, wishlist, addresses, cart v2, reviews, cash orders, Stripe checkout session.
- Identified and documented API limitations, including broken keyword search and over-permissive order endpoints.
- Selected Cart v2 + v1 checkout session as the implementation path.
- Defined the BFF route map, security model, rendering strategy, design system, page map, and phase plan.
- Created `API_MAP.md` and `PROJECT_PLAN.md`.

---

## Completed in Phase 1

### Application shell

- Next.js 16.4.6 App Router app in `freshcart/` with React 19 and strict TypeScript.
- Tailwind CSS v4 via `@tailwindcss/postcss`, shadcn/ui (`radix-nova` preset, 21 primitives).
- TanStack Query, Zustand, Axios, React Hook Form, `@hookform/resolvers`, Zod, Lucide, Sonner, `server-only`.
- Design tokens in `src/app/globals.css`: deep forest green, warm cream, terracotta; radius/shadow scale.
- Fonts: Fraunces (display) + Manrope (body) through `next/font`.
- Root layout with metadata, providers, and Sonner toaster.
- Placeholder branded homepage, `not-found.tsx`, and `error.tsx`.
- `next.config.ts` with allowlisted remote images and baseline security headers
  (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`).

### Typed API layer

- `src/types/api.ts` — types derived from live responses.
- `src/lib/api/client.ts` — server-only Axios client, `token` header, `ApiError` mapping.
- `src/lib/api/auth.ts` — signup/signin/verify/reset/update helpers.
- `src/lib/api/bff.ts` — same-origin (CSRF) checks, JSON body validation, safe error responses, public origin resolution.
- `src/lib/api/envelopes.ts` — response unwrapping.

### Session and security

- `fc_token` — upstream JWT in an `HttpOnly`, `SameSite=Lax`, `Secure` (production) cookie, 90-day max age.
- `fc_user` — display metadata only (`id`, `name`, `email`, `phone`, `role`), same cookie flags.
- Identity always comes from `GET /auth/verifyToken`; the token payload is verified, never merely decoded.
- `fc_user` is consulted only when its `id` matches the verified token id; role is never taken from the display cookie.
- `requireSession` derives the user id server-side; no protected operation accepts a client-supplied user id.
- Invalid/expired tokens return `401` and clear both cookies.
- `src/proxy.ts` fast-path redirects for `/cart`, `/wishlist`, `/checkout`, `/account`, `/allorders`, preserving `?next=`.
- `(protected)/layout.tsx` repeats the check with the API server-side.
- Mutating BFF routes validate `Origin` and reject cross-origin requests.
- Environment parsing in `src/lib/config/env.ts`; `API_BASE_URL` is server-only.

### Auth BFF routes

`POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`,
`GET /api/auth/session`, `POST /api/auth/forgot-password`,
`POST /api/auth/verify-reset-code`, `POST /api/auth/reset-password`,
`PUT /api/auth/change-password`, `PUT /api/account`.

- Registration/login establish both cookies.
- `changeMyPassword` tokens omit `name`/`role`; the BFF re-signs in with the new password to obtain a complete token and falls back to the change token.
- Account update omits an unchanged email (the upstream rejects it).
- Logout clears cookies; the upstream has no revocation endpoint (see limitations).

### Catalog BFF routes

`GET /api/products`, `GET /api/products/[id]`,
`GET /api/products/[id]/reviews`, `POST /api/products/[id]/reviews`,
`GET /api/categories`, `GET /api/categories/[id]`,
`GET /api/categories/[id]/subcategories`, `GET /api/subcategories`,
`GET /api/brands`, `GET /api/brands/[id]`, `GET /api/health`.

- Cached catalog service (`src/lib/catalog/catalog.ts`): fetches the real 56-product catalog in two pages, 5-minute TTL, single-flight refresh.
- Pure query engine (`src/lib/catalog/query.ts`): multi-token case-insensitive search, category/slug/`category[in]`/brand/price/rating filters, sorting, pagination, and a 50-item limit clamp.
- Search fallback exists because upstream `keyword` always returns 0.

### Supporting helpers

- `src/lib/orders/access.ts` — order ownership check against the verified session id.
- `src/lib/payments/status.ts` — payment-state interpretation; a Stripe redirect is never proof of payment.
- `src/lib/query/keys.ts` — centralized TanStack Query keys.
- `src/lib/validation/auth.ts` — Zod schemas for auth/account payloads.
- `.env.example`, `README.md`, `API_MAP.md`, `PROJECT_PLAN.md`.

---

## Phase 1 security remediation (2026-11-29)

The read-only security review found two required fixes and three follow-ups. All
five were addressed without changing the BFF architecture or starting Phase 2.

### F1 — Sensitive error logging (fixed)

- Added `src/lib/logging/safe-error.ts` (`toSafeLog`). It returns only `name`,
  numeric `status`, scalar `code`, and a redacted/truncated `message`.
- It never serializes `stack`, `cause`, `config`, `headers`, `request`, or
  `response.data`. JWT-, Bearer-, and `token=/password=/cookie=`-shaped text is
  redacted.
- Replaced every raw `console.error(..., error)` in `handleRouteError`,
  `getSession`, and the client error boundary with `toSafeLog(error)`.
- Regression test: `tests/safe-error.test.mjs` builds an Axios-shaped error with
  a token-bearing `config` and asserts the serialized log contains no JWT,
  password, cookie, config, cause, response body, or stack.

### F2 — Account enumeration (fixed)

- `POST /api/auth/forgot-password` always returns `200` with the constant
  message `"If an account exists for that email, a reset code has been sent."`
  Upstream 404 messages are never forwarded.
- `PUT /api/auth/reset-password` normalises **both** an unknown email (upstream
  404) and a known email without a verified code (upstream 400 `reset code not
  verified`) to the same `400` response: `"Invalid or expired reset code.
  Please request a new one."`
  - Normalising only the 404 to a success would still let an attacker
    distinguish a real account (400 code-not-verified) from an unknown one
    (200). Matching the no-code response closes that gap.
- Genuine validation errors (Zod/upstream 400 for bad input) and upstream
  failures still pass through `handleRouteError`.
- Tests compare known vs unknown responses for both endpoints and assert the
  body is byte-identical and never echoes the submitted address.

### F3 — Host-header trust (fixed)

- Production now requires an explicit `APP_URL`. `NEXT_PUBLIC_APP_URL` is only a
  local-development fallback; it is ignored in production.
- `APP_URL` is validated as `http(s)` and normalised to a bare origin at startup.
- `assertSameOrigin` in production:
  - rejects when `APP_URL` is missing (fails closed with a generic 500);
  - requires the `Host` header to equal the configured host;
  - requires `Origin` (when present) to equal `APP_URL` exactly.
- `getPublicOrigin` returns `APP_URL` in production, so Stripe return URLs can
  never be derived from an untrusted Host header.
- Development keeps the previous flexible behaviour (`localhost`, LAN previews).
- Tests: forged `Host` is rejected with 403; cross-site/no-Origin and
  evil-Origin requests are rejected; same-origin metadata is allowed; a second
  production server started without `APP_URL` rejects mutations with a generic
  500 and issues no token.

### F5 — Persistent automated tests (fixed)

- Moved the suites from `%TEMP%` into `tests/`:
  - `tests/run.mjs` — starts a production server on a free port, sets `APP_URL`,
    runs the suites, then runs the fail-closed server without `APP_URL`.
  - `tests/smoke.mjs` — catalogue, filters, auth, cookies, CSRF, session,
    logout, protected redirect.
  - `tests/security.mjs` — unchanged-email update, invalid token, password
    change/re-login, enumeration normalisation, Host/Origin enforcement.
  - `tests/safe-error.test.mjs` — logging regression.
  - `tests/fail-closed.mjs` — missing production `APP_URL`.
  - `tests/lib.mjs` — shared request/cookie/assert helpers.
- `npm test` runs the test suite. The runner builds automatically when no
  production build exists. Since Phase 8, the default is synthetic-only; the
  full live suites require explicit flags and are documented in `README.md`.
- No test depends on a pre-existing account or hardcoded real credentials. Each
  run registers a fresh random account and generates its password.
- Catalogue assertions are data-tolerant (counts are not hardcoded), so upstream
  catalogue changes do not break the suite.

### F7 — `VerifyTokenResponse` type (fixed)

- `decoded.role` is now optional, matching real upstream tokens (notably
  `changeMyPassword`).
- `buildUser` and `buildSessionFromToken` already fall back to `"user"`; the
  fallback is unchanged.

### Changed files

- `src/lib/logging/safe-error.ts` (new)
- `src/lib/api/bff.ts`
- `src/lib/auth/session.ts`
- `src/app/error.tsx`
- `src/lib/config/env.ts`
- `src/app/api/auth/forgot-password/route.ts`
- `src/app/api/auth/reset-password/route.ts`
- `src/types/api.ts`
- `tests/` (new: `run.mjs`, `lib.mjs`, `smoke.mjs`, `security.mjs`,
  `safe-error.test.mjs`, `fail-closed.mjs`)
- `package.json` (`test` script)
- `.gitignore` (`/tests/.tmp/`)
- `.env.example` (APP_URL guidance)
- `PROJECT_STATUS.md`

---

## Phase 1 verification

| Check | Result |
| --- | --- |
| `npm test` | ✅ All suites passed (unit + smoke + security + fail-closed) |
| `npm run typecheck` | ✅ No errors |
| `npm run lint` | ✅ No warnings/errors |
| `npm run build` | ✅ Compiled; 2 pages, 19 BFF route handlers, proxy |
| Production smoke | ✅ Catalogue, filters, auth, cookies, CSRF, session, logout, redirect |
| Security suite | ✅ Password change, enumeration, Host/Origin, invalid token |
| Fail-closed suite | ✅ Mutations rejected without `APP_URL` |

`npm test` starts its own production server on a free port and supplies
`APP_URL`; it does not need a manually running server. Each run registers a
fresh account, so no test account or credential is committed or required.

Smoke coverage (live API, production build):

- Health reports upstream reachable; homepage renders.
- Catalog: dynamic product/category data; keyword search; category/brand/price
  filters; sort; pagination; limit clamp to 50; unknown product → 404.
- Auth: anonymous session null; cross-origin login blocked; wrong password 401
  with the generic message; registration sets `HttpOnly`, `SameSite=Lax`,
  `Secure` (production) cookies; session restored; account update; unauth
  account update rejected.
- Logout clears the token cookie; protected page redirects to
  `/login?next=%2Faccount`.
- Security: unchanged-email update; invalid token clears cookies; password
  change sets a replacement token that authenticates; old password rejected;
  new password works; name fallback survives a token without a name claim;
  known/unknown forgot and reset responses are identical; forged Host,
  cross-site metadata, and evil Origin are rejected; missing `APP_URL` fails
  closed.

---

## Completed in Phase 2 (2026-11-30)

Phase 2 delivers the shared storefront shell and a real-data homepage. No Phase 3
catalog, auth, cart, checkout, or account screens were started.

### Shared storefront shell

- `src/components/layout/site-header.tsx` — sticky header with the FreshCart
  wordmark, desktop navigation (Home, Products, Categories, Brands), an account
  entry point, wishlist/cart icon actions, mobile menu, and a full-width mobile
  search row.
- `src/components/layout/site-footer.tsx` — forest-green footer with brand copy,
  shop/account navigation, trust points, and a responsive column layout.
- `src/components/layout/mobile-nav.tsx` — accessible Radix sheet with search,
  primary navigation, account links, and a catalogue CTA.
- `src/components/layout/nav-links.tsx` — active-route highlighting via
  `usePathname` and `aria-current`.
- `src/components/layout/search-form.tsx` — progressive-enhancement GET form
  targeting `/products?keyword=…`; works without JavaScript, so the keyword is
  shareable and back/forward-safe.
- `src/components/layout/logo.tsx` — light and inverse wordmark variants.
- The root layout now renders the header and footer around every route, keeps the
  footer at the bottom of short pages, and provides a skip link to `#main-content`.

### Reusable components

| Component | Path | Notes |
| --- | --- | --- |
| `ProductCard` | `src/components/shared/product-card.tsx` | Real category/brand, rating, review count, EGP price, stock state; links by `_id`. |
| `ProductGrid` | `src/components/shared/product-grid.tsx` | 2/3/4-column responsive grid with an empty state. |
| `ProductSkeleton` | `src/components/shared/product-skeleton.tsx` | Single card and grid skeletons; no layout shift. |
| `EmptyState` | `src/components/shared/empty-state.tsx` | Icon, title, description, optional action. |
| `ErrorState` | `src/components/shared/error-state.tsx` | `role="alert"`, terracotta treatment, optional action. |
| `SectionHeading` | `src/components/shared/section-heading.tsx` | Eyebrow, serif heading, description, “view all” link. |
| `CategoryCard` | `src/components/shared/category-card.tsx` | Cover image, product count, hover treatment, skeleton variant. |
| `ProductImage` | `src/components/shared/product-image.tsx` | Client island: `next/image` + graceful fallback if a remote asset fails. |

### Homepage

- `src/app/page.tsx` is a Server Component with `dynamic = "force-dynamic"` so
  builds do not depend on the live API. It renders:
  - a forest-green hero with a real featured product selected from the catalogue
    (rating, sold count, price, image), plus links to products and categories;
  - a “Shop by category” grid built from real categories, filtered to categories
    that actually contain products and sorted by product count;
  - a “Fresh arrivals” grid of the eight most recent real products;
  - a final catalogue CTA band.
- Async sections use `Suspense` with skeletons, catch upstream failures in
  server-side try/catch blocks, log only through `toSafeLog`, and render
  `ErrorState` without crashing the rest of the page.
- Empty catalogues render `EmptyState`; missing images render the `ProductImage`
  fallback.

### API usage

- Upstream reads: `GET /api/v1/products`, `GET /api/v1/categories`,
  `GET /api/v1/brands`, `GET /api/v1/subcategories` through the existing cached
  `getCatalog()` service. The hero, categories, and arrivals sections share the
  same in-flight request and 5-minute snapshot, so there is no duplicate fetch.
- No new BFF routes were added in Phase 2. Existing routes remain available:
  `GET /api/products`, `GET /api/categories`, `GET /api/brands`,
  `GET /api/products/[id]`, and the auth/session routes.
- Search submits `?keyword=` to `/products`; the Phase 3 listing page will
  consume it. Header/nav/footer links target the Phase 3–5 routes.

### Technical notes

- Server Components are the default. The only client islands are the image
  fallback, active nav highlighting, and the mobile sheet.
- TanStack Query is intentionally not used on the homepage: all homepage data is
  already server-rendered from the cached catalog service. It remains the plan
  for interactive catalog filters (Phase 3) and cart/wishlist state (Phase 5).
- The header’s cart/wishlist actions support an optional count badge, but no
  count is rendered until cart/wishlist data exists in Phase 5.
- Images use `next/image` with `fill`, fixed aspect ratios, `sizes`, and the
  existing `ecommerce.routemisr.com` remote allowlist; layout shift and broken
  images are handled.
- No mock products, fake responses, new dependencies, or security regressions
  were introduced. Phase 1 BFF, cookie, CSRF, and logging behaviour is unchanged.

### Responsive behaviour

| Width | Layout |
| --- | --- |
| 375 px | Mobile sheet navigation; compact header actions; full-width search row; one-column hero; two-column product grid; one-column category cards and footer. |
| 768 px | Desktop nav appears; search remains a full-width row; three-column category/product grids; two-column footer with stacked brand/trust blocks. |
| 1024 px | Full-width search row remains; desktop nav and account/cart actions share one header row; four-column product grid; three-column category grid (six columns when more than three populated categories exist); multi-column footer. |
| 1440 px | Inline header search appears at 1280 px and above; same grid structure with wider gutters and larger hero/product imagery; max content width capped at 80rem. |

The page was browser-checked at exactly 375, 768, 1024, and 1440 px using an
isolated same-origin test harness, plus the 1280 px inline-search breakpoint.
No horizontal overflow, broken images, overlapping header elements, or layout
shift was found. The header search moved from `lg` to `xl` after the 1024 px
check showed the inline form squeezing the sign-in button; category names now
wrap to two lines instead of truncating mid-word.

### Files changed in Phase 2

- `.gitignore` — un-ignores `.env.example`.
- `src/app/layout.tsx` — shared header/footer and flex page shell.
- `src/app/page.tsx` — real-data homepage (replaces the Phase 1 placeholder).
- `src/app/error.tsx`, `src/app/not-found.tsx` — heights adjusted for the shell.
- `src/lib/format.ts` — EGP and compact-number formatting (new).
- `src/components/layout/` — header, footer, logo, nav, mobile menu, search (new).
- `src/components/shared/` — product card/grid/skeleton, category card, empty and
  error states, section heading, image fallback (new).
- `src/components/home/` — hero, categories section, featured products section
  (new).
- `tests/smoke.mjs` — homepage assertions for navigation, search, sections,
  footer, real products, and real categories.
- `PROJECT_STATUS.md`.

### Phase 2 verification

| Check | Result |
| --- | --- |
| `npm test` | ✅ Safe-error + smoke + security + fail-closed suites passed |
| `npm run typecheck` | ✅ No errors |
| `npm run lint` | ✅ No warnings/errors |
| `npm run build` | ✅ Compiled; dynamic homepage + 19 BFF route handlers + proxy |
| Homepage console | ✅ No errors in the in-app browser |
| Real-data check | ✅ Homepage HTML contains API product and category IDs |
| Breakpoint review | ✅ Exact 375/768/1024/1440 px checks: no overflow, broken images, header overlap, or CLS |
| Search submission | ✅ Desktop and mobile forms reached `/products?keyword=shawl` and `/products?keyword=track+top` |
| API failure mode | ✅ Upstream unreachable: page still returned 200 with the hero fallback and both section error states |
| `.env.example` | ✅ Not ignored (`git check-ignore` exit 1; visible as untracked) |

Final review fixes: the inline header search now appears at `xl` instead of
`lg`, the sign-in link cannot wrap, the logo tagline is 0.6 rem, category titles
wrap to two lines, and loading skeletons no longer render duplicate headings or
the wrong category column count.

Phase 2 adds these smoke assertions: header/hero links to the storefront routes,
the GET search form with `name="keyword"`, both homepage section headings, the
shared footer, real product links, real category links, and removal of the Phase
1 “Foundation checklist” placeholder.

### Phase 2 limitations

- `/products`, `/categories`, `/brands`, `/login`, `/wishlist`, `/cart`, and the
  product/category detail routes are intentionally **not implemented** in Phase
  2. They are linked because they are required navigation destinations, and
  prefetching is disabled (`prefetch={false}`) so Next does not emit 404 prefetch
  requests. Clicking them before Phases 3–5 reaches the 404 page.
- The header shows a static “Sign in” entry point; the session-aware account menu
  belongs to Phase 4.
- Cart/wishlist badges are wired but have no data source until Phase 5.
- The homepage first request may be slower while the 5-minute catalog snapshot
  warms; later requests reuse it.
- Brands and newsletter homepage sections from the longer project plan were not
  added because this pass was scoped to hero, categories, products, and links.

---

## Completed in Phase 3 (2026-12-02)

Phase 3 delivers the full product catalog on live API data. Auth, cart/wishlist
mutations, checkout, and account screens were intentionally not started.

### Routes

| Route | File | Behaviour |
| --- | --- | --- |
| `/products` | `src/app/products/(index)/page.tsx` | Listing with search, category/brand/price/rating filters, sorting, pagination, active-filter chips, mobile filter sheet, loading/empty/error states. |
| `/products/[id]` | `src/app/products/[id]/page.tsx` | Gallery, name, price, stock, description/details, rating summary, review feed, related products, disabled cart/wishlist actions, 404 for unknown ids. |
| `/categories` | `src/app/categories/(index)/page.tsx` | Real categories with live product counts and links. |
| `/categories/[id]` | `src/app/categories/[id]/page.tsx` | Category header, subcategory chips, products in the category, related catalogue links, 404 for unknown ids. |
| `/brands` | `src/app/brands/(index)/page.tsx` | Real brands with live product counts and links. |
| `/brands/[id]` | `src/app/brands/[id]/page.tsx` | Brand header, category breakdown, products from the brand, 404 for unknown ids. |

List routes live in `(index)` route groups so their `loading.tsx` does not wrap
the `[id]` routes and start streaming before a detail page can return a real 404.

### URL contract and data flow

- Search params are the single source of truth:
  `keyword`, `category`, `category[in]`, `subcategory`, `brand`, `minPrice`,
  `maxPrice`, `minRating`, `sort`, `page`.
- Server Components read `searchParams`, call the cached `getCatalog()` snapshot
  and the pure `queryCatalog()` engine, then render. No client-side catalog
  fetching and no full-catalog fetch per request.
- Interactive controls (filters, sort, price form, mobile sheet, gallery) are
  client islands that push URLs with `useRouter`; they receive current values as
  props instead of reading `useSearchParams`, so the server render stays
  authoritative and back/forward works.
- Unknown or out-of-range `page` values clamp to the last page; invalid
  category/brand/product ids call `notFound()` in `generateMetadata` and again in
  the page as a fallback.
- `src/lib/catalog/url.ts` centralises sort/rating options, parameter
  normalisation, href building, page clamping, filter counting, and result-range
  labels. `src/lib/catalog/stats.ts` computes category, brand, and subcategory
  product counts from the same snapshot.

### Search

- Upstream `keyword` remains broken (always 0 results), so search runs locally in
  `queryCatalog()` over the cached real catalogue.
- Multi-token queries are split and AND-matched case-insensitively across title,
  description, category, brand, and subcategory names.
- Search combines with every filter and sort option; the header search form
  submits `GET /products?keyword=…`, so results are shareable and work without
  JavaScript.
- Matching and non-matching searches both have dedicated headings, active-filter
  chips, result counts, and empty-state actions.

### Product detail

- Image gallery with five thumbnails, `aria-pressed` state, and graceful image
  fallbacks; thumbnails stay on one row on mobile.
- Price, stock/availability, category, brand, subcategories, description, and
  product details come from the cached product record.
- Reviews are fetched from `GET /v1/products/:id/reviews?page=1&limit=6` inside a
  `Suspense` boundary. A reviews failure renders an inline notice and leaves the
  product intact; the first six published reviews and the total count are shown.
- Related products are real products from the same category, excluding the
  current product, with working detail links.
- “Add to cart” and “Add to wishlist” are visibly disabled and accompanied by a
  note that those features arrive in a later phase.

### Reusable catalog UI

| Component | Path | Notes |
| --- | --- | --- |
| `CatalogFilters` | `src/components/catalog/catalog-filters.tsx` | Category/brand/rating controls and price form; builds URLs and clears individual filters. |
| `CatalogFilterSheet` | `src/components/catalog/catalog-filter-sheet.tsx` | Mobile Radix sheet wrapping the same filters; closes after a selection. |
| `CatalogSort` | `src/components/catalog/catalog-sort.tsx` | Native select that preserves existing params. |
| `ActiveFilters` | `src/components/catalog/active-filters.tsx` | Removable chips plus “Clear all filters”. |
| `Pagination` | `src/components/catalog/pagination.tsx` | Page links with current page, bounds, and result range. |
| `ProductGallery` | `src/components/catalog/product-gallery.tsx` | Client thumbnail/main-image switcher. |
| `ProductPurchaseActions` | `src/components/catalog/product-purchase-actions.tsx` | Disabled cart/wishlist buttons and launch note. |
| `ProductReviewsSection` / `ProductReviews` / skeleton | `src/components/catalog/` | Async review fetch with failure isolation and loading skeleton. |
| `CatalogPageHeader` / `CatalogBreadcrumbs` | `src/components/catalog/` | Shared header, breadcrumbs, media, and actions. |
| `CatalogErrorState` / `RouteError` | `src/components/catalog/` | Inline server-side error state and client route error boundary. |
| `BrandCard` / `RatingStars` | `src/components/shared/` | Brand tile with count and skeleton; accessible star display. |

`ProductGrid` gained an `emptyAction` prop so listing pages can render a
route-specific empty state without duplicating the grid.

### API usage

- No new BFF routes were required. Catalog pages call the server-only cached
  catalog service directly, reusing the existing 5-minute snapshot and in-flight
  deduplication.
- Upstream reads: `GET /v1/products`, `/v1/categories`, `/v1/brands`,
  `/v1/subcategories`, and `/v1/products/:id/reviews`.
- Existing BFF endpoints remain unchanged: `GET /api/products`,
  `GET /api/products/[id]`, `GET /api/products/[id]/reviews`,
  `POST /api/products/[id]/reviews`, `GET /api/categories`,
  `GET /api/categories/[id]`, `GET /api/categories/[id]/subcategories`,
  `GET /api/subcategories`, `GET /api/brands`, `GET /api/brands/[id]`,
  `GET /api/health`.
- Credentials and `API_BASE_URL` stay server-side; no token or upstream URL is
  exposed to catalog client components.

### Failure and empty states

- API failure renders an inline `ErrorState`/`CatalogErrorState` with a
  full-reload “Try again” action; pages still return 200 and do not crash.
- Empty result sets render a specific message (search, filters, or catalogue)
  with a clear-filters action.
- Unknown product/category/brand ids render the branded not-found page with a
  real 404 status.

### 404 implementation note

Next can only set an HTTP 404 before the first byte is flushed. Streaming metadata
can flush the shell before a detail page's existence check completes, turning a
late `notFound()` into a 200. The fix is targeted:

- Detail pages call `notFound()` inside `generateMetadata` when the cached
  catalogue genuinely lacks the requested id. Metadata resolution therefore fails
  before the initial UI is sent.
- The page-level `notFound()` remains as a fallback.
- The existence check reuses `getCatalog()`, so there is no extra upstream
  request.
- If `getCatalog()` fails, `generateMetadata` returns a generic title and the page
  renders its existing error state. An upstream outage never becomes a false 404.
- `next.config.ts` no longer overrides `htmlLimitedBots`, so normal browsers keep
  streaming metadata and known HTML-limited bots keep blocking metadata.

List routes remain in `(index)` groups so a list `loading.tsx` cannot start
streaming above a detail route. Detail pages use in-page `Suspense` for loading
feedback instead of route-level `loading.tsx`.

### Responsive behaviour

| Width | Catalog layout |
| --- | --- |
| 375 px | Two-column product grid; filter controls behind a sheet; single-column detail; gallery thumbnails in one five-column row; stacked category/brand headers. |
| 768 px | Three-column product grid; filters in the sidebar; two-column detail; three-column related products. |
| 1024 px | Four-column product grid; persistent sidebar filters; two-column detail with sticky summary. |
| 1440 px | Same structure with wider gutters and a capped 80rem content width. |

Browser checks covered all six routes at 375 and 1440 px, plus `/products` and
`/products/[id]` at 768 and 1024 px. No horizontal overflow, broken images,
overlapping controls, or console errors were found. Interaction checks covered
the mobile filter sheet, category + price + rating filters, active chips, clear
all, sorting, matching and non-matching search, pagination, gallery switching,
related-product navigation, disabled actions, and invalid ids.

### Phase 3 verification

| Check | Result |
| --- | --- |
| `npm test` | ✅ Safe-error + smoke + catalog HTTP + security + fail-closed + failure-mode suites passed |
| `npm run typecheck` | ✅ No errors |
| `npm run lint` | ✅ No warnings/errors |
| `npm run build` | ✅ Compiled; all catalog routes plus 19 BFF route handlers |
| Catalog smoke | ✅ Search, filters, sort, pagination, detail content, related products, category/brand pages |
| Detail HTTP statuses | ✅ Valid product/category/brand return 200; invalid ids return 404 |
| Streaming metadata | ✅ Normal browser requests keep streaming metadata; known bots keep blocking metadata |
| Reviews streaming | ✅ Reviews fallback is in the first chunk; resolved reviews arrive in a later chunk |
| Failure mode | ✅ All catalog routes render a graceful error state when upstream is unreachable, with no false 404 |
| Browser console | ✅ No errors on checked routes |

`tests/catalog-http.mjs` verifies the six detail status codes, the streaming
metadata decision, and that the reviews `Suspense` boundary streams after the
initial shell. `tests/failure.mjs` starts a production server pointed at an
unreachable API (`API_BASE_URL=http://127.0.0.1:9`) and asserts that every catalog
route still returns 200 with a visible error state.

### Phase 3 limitations

- The catalogue is a 5-minute snapshot. Products changed upstream can take up to
  five minutes to appear, and search/filter/sort results are computed from that
  snapshot rather than upstream query parameters.
- Search is token-AND matching, not relevance-ranked full-text search.
- Reviews show the first six published reviews; review submission is not exposed
  in the UI yet.
- Category/brand “related” products are the real products in that category or
  brand, not a recommendation model.
- Cart and wishlist actions are intentionally disabled until Phase 5.
- Product/category/brand detail pages have no route-level `loading.tsx`; loading
  feedback comes from the page shell and the reviews `Suspense` boundary.

### Files changed in Phase 3

- `src/app/products/`, `src/app/categories/`, `src/app/brands/` — list and detail
  routes, `error.tsx`, `not-found.tsx`, and list `loading.tsx` files.
- `src/components/catalog/` — filters, mobile sheet, sort, active filters,
  pagination, gallery, purchase actions, reviews, headers, breadcrumbs, error
  states (new).
- `src/components/shared/brand-card.tsx`, `rating-stars.tsx` (new);
  `product-grid.tsx` (`emptyAction`).
- `src/lib/catalog/url.ts`, `stats.ts` (new); `query.ts` (`findProduct`).
- `next.config.ts` — no `htmlLimitedBots` override; Next's default bot list is
  used, so normal browsers keep streaming metadata.
- `src/app/products/[id]/page.tsx`, `src/app/categories/[id]/page.tsx`,
  `src/app/brands/[id]/page.tsx` — `generateMetadata` calls `notFound()` only when
  the cached catalogue genuinely lacks the id; fetch failures return a generic
  title so the page can render its error state.
- `tests/catalog-http.mjs` (new) — six detail status codes, streaming metadata,
  and reviews `Suspense` streaming; `tests/run.mjs` wires it in.
- `tests/smoke.mjs` — Phase 3 assertions; `tests/failure.mjs` — unreachable-API
  suite.
- `PROJECT_STATUS.md`.

---

## Completed in Phase 4 (2026-12-02)

Phase 4 delivers the authentication UI on top of the Phase 1 BFF routes. No BFF
route, cookie flag, CSRF check, origin check, or safe-error behaviour was changed,
and no new dependency was added.

### Routes

| Route | File | Behaviour |
| --- | --- | --- |
| `/login` | `src/app/(auth)/login/page.tsx` | Email/password form; server-redirects an authenticated visitor; safe `next` handling. |
| `/register` | `src/app/(auth)/register/page.tsx` | Name, email, phone, password, confirmation; signs the new account in; server-redirects authenticated visitors. |
| `/forgot-password` | `src/app/(auth)/forgot-password/page.tsx` | Requests a reset code and shows the generic confirmation; never reveals whether the address exists. |
| `/reset-password` | `src/app/(auth)/reset-password/page.tsx` | Two-step flow: verify the emailed code, then set the new password; prefills the email from the recovery link. |
| `/account` | `src/app/(store)/(protected)/account/page.tsx` | Server-protected profile details, change-password form, and sign-out. |

Every auth page is a Server Component that reads the verified session
server-side. A signed-in visitor is redirected to the safe `next` target
(default `/account`), so login/register/recovery pages are not shown again. The
account page lives inside the existing `(protected)` layout and re-checks the
session before rendering.

### Forms and client islands

| Component | Path | Notes |
| --- | --- | --- |
| `AuthShell` | `src/components/auth/auth-shell.tsx` | Shared editorial frame; decorative panel hidden below `lg`. |
| `FormField` | `src/components/auth/form-field.tsx` | Label, hint, and `role="alert"` error wiring through `aria-describedby`. |
| `FormAlert` | `src/components/auth/form-alert.tsx` | Form-level error and success banners. |
| `PasswordInput` | `src/components/auth/password-input.tsx` | Accessible show/hide toggle with `aria-pressed`. |
| `LoginForm` | `src/components/auth/login-form.tsx` | React Hook Form + Zod; BFF error mapping; refresh after success. |
| `RegisterForm` | `src/components/auth/register-form.tsx` | Five-field validation, server field errors, automatic sign-in. |
| `ForgotPasswordForm` | `src/components/auth/forgot-password-form.tsx` | Generic “check your inbox” state; link to enter the code. |
| `ResetPasswordForm` | `src/components/auth/reset-password-form.tsx` | Code step, password step, success state, back to request a new code. |
| `ChangePasswordForm` | `src/components/auth/change-password-form.tsx` | Current/new/confirm validation; success notice and session refresh. |
| `ProfileForm` | `src/components/auth/profile-form.tsx` | Name/email/phone update with server errors and success notice. |
| `LogoutButton` | `src/components/auth/logout-button.tsx` | Clears BFF cookies, refreshes the server tree, returns home. |
| `AccountMenu` | `src/components/layout/account-menu.tsx` | Header avatar, account links, and sign-out; signed-out link otherwise. |

`apiFetch` in `src/lib/api/browser-client.ts` posts JSON to the existing
same-origin BFF routes, and `applyApiError` in
`src/lib/forms/apply-api-error.ts` maps `fieldErrors` onto React Hook Form fields.
Unexpected/network failures fall back to a safe form-level message.

### Validation contract

- Registration requires a name (2–60 characters), a valid email, exactly 11
  ASCII digits for the phone (no `+`, spaces, hyphens, or other separators), and
  a password of 8–72 characters containing an uppercase letter, a lowercase
  letter, a number, and a non-whitespace special character. The shared Zod schema
  runs on the BFF, so the HTML form cannot bypass these rules.
- The same password rules apply to reset and change-password. Login keeps its
  minimal `min(1)` rule so accounts created before the complexity rule can still
  sign in.
- The profile, address-book, and checkout phone fields keep the permissive
  international/formatting rule so previously saved numbers remain editable.

### Session-aware navigation

- `SiteHeader` is now an async Server Component. It reads the verified session
  and passes only display metadata to `AccountMenu` and `MobileNav`.
- Signed in: the header shows initials and the first name (name appears at `xl`),
  with links to the account page, change-password anchor, and sign-out.
- Signed out: the header shows the existing “Sign in” entry point.
- `MobileNav` shows the signed-in name/email, “My account”, wishlist/cart links,
  and sign-out; signed-out users see “Sign in”. The session summary comes from the
  server, never from `fc_user` alone.

### Security behaviour

- The JWT remains only in the `HttpOnly` `fc_token` cookie. No client component
  reads it, and no response, page, or client bundle contains the token.
- `fc_user` is still display metadata only; identity comes from
  `GET /auth/verifyToken` through `getSession()`.
- All mutations still pass the existing Origin/Host/CSRF checks. No BFF route was
  added or bypassed.
- `safeNextPath` accepts only rooted single-slash paths and rejects
  protocol-relative URLs, backslashes, external origins, and auth pages.
- Login/registration redirects happen only after the BFF returns success, then
  `router.refresh()` makes the server-rendered session authoritative.
- Logout and a successful password reset clear `fc_token` and `fc_user`.
- Validation errors stay inline; upstream messages are shown only through the
  existing safe error mapping.

### Loading, error, and accessibility states

- Submit buttons disable and show a spinner while pending; forms set
  `aria-busy`.
- Field errors are linked with `aria-invalid`/`aria-describedby`; form-level
  errors use `role="alert"`.
- Success states are announced in the same region; password recovery uses an
  ordered progress indicator.
- Inputs use correct `autoComplete`, `inputMode`, and `type` values; the reset
  code uses `one-time-code`.

### Responsive behaviour

| Width | Auth layout |
| --- | --- |
| 375 px | Single-column auth card, full-width inputs and buttons, mobile sheet navigation with account state, single-column account sections. |
| 768–1023 px | Auth card centred; account sections stack; account menu shows initials only. |
| 1024 px | Two-column account layout; editorial auth panel appears. |
| 1440 px | Same structure with wider gutters; header shows the first name and account dropdown. |

### Verification

| Check | Result |
| --- | --- |
| `npm test` | ✅ All suites passed (safe-error, smoke, catalog HTTP, security, auth, fail-closed, failure-mode) |
| `npm run typecheck` | ✅ No errors |
| `npm run lint` | ✅ No warnings/errors |
| `npm run build` | ✅ Compiled; auth/account routes plus the existing BFF handlers and proxy |
| `tests/auth.mjs` | ✅ 11 groups: pages, registration validation, registration success/session, duplicate registration, login success/failure, protected redirects, expired/invalid sessions, change password, logout, generic recovery, token-exposure scan |
| Browser, 375 px | ✅ Login, register, forgot/reset pages; invalid login alert; registration → `/account`; mobile menu account state; no horizontal overflow |
| Browser, 1440 px | ✅ Same pages, account grid, header dropdown, signed-in redirect, logout state |
| Client storage | ✅ No `localStorage`/`sessionStorage` keys; `document.cookie` empty to JS; no JWT-shaped value in rendered HTML |
| Console | ✅ No application console errors on the checked flows |

Browser checks used the production build in headless Edge 158 driven over CDP,
with exact 375 × 900 and 1440 × 900 viewports. The auth suite also asserts that
built client bundles contain no `fc_token`, `localStorage.setItem`,
`sessionStorage.setItem`, or `document.cookie`.

### Authentication layout refinement (2026-12-02)

The four auth routes now use a dedicated route group with their own minimal
header, while the storefront shell lives in a separate group. All URLs are
unchanged.

- `src/app/(auth)/layout.tsx` wraps `/login`, `/register`, `/forgot-password`,
  and `/reset-password` with `AuthHeader`.
- `src/components/layout/auth-header.tsx` — FreshCart wordmark linking to `/`,
  a subtle “Back to store” link, the skip link, and a 4rem/5rem responsive bar.
  It contains no announcement bar, search, desktop/mobile navigation, account
  menu, wishlist, or cart action.
- `src/app/(store)/layout.tsx` renders the existing `SiteHeader` for `/`,
  `/products`, `/categories`, `/brands`, and `/account`. The storefront header
  itself was not modified.
- Root `src/app/layout.tsx` now owns only the document, providers, content
  wrapper, and footer. Auth pages keep the existing storefront footer.
- `src/app/(store)/not-found.tsx` keeps the storefront header on catalog 404s.
  The root `not-found.tsx` is header-free because its RSC boundary is shared by
  every page; the 404 body still links back to the store.

Phase 2–3 route files listed earlier now live under `src/app/(store)/`; their
URLs and behaviour are unchanged.

| Check | Result |
| --- | --- |
| 375 px, all four auth routes | ✅ Exactly one 65 px minimal header; logo left, “Back to store” right, same row; no storefront menu, search, account menu, or announcement bar; no horizontal overflow |
| 1440 px, all four auth routes | ✅ Exactly one 81 px minimal header aligned with the auth shell; no storefront navigation |
| Storefront `/` and `/products` | ✅ Existing full header, search, mobile menu, and announcement bar remain |
| Signed-in `/account` | ✅ Existing storefront header and account menu remain |
| Auth flows | ✅ Registration → `/account`; signed-out `/account` → `/login?next=%2Faccount`; invalid login alert; logout; no console errors |
| Storage | ✅ No `localStorage`/`sessionStorage` keys; `document.cookie` empty to JS; no JWT in HTML |
| `npm test` | ✅ All suites passed |
| `npm run typecheck` / `npm run lint` / `npm run build` | ✅ No errors or warnings |

Browser checks used the production build in headless Edge 158 over CDP at exact
375 × 900 and 1440 × 900 viewports. The auth suite now also asserts that the
four auth pages render “Back to store” and omit the storefront search, mobile
menu, account menu, and announcement bar, while `/` and `/account` keep the full
storefront header.

### Phase 4 limitations

- The upstream emails the reset code, and this environment cannot read that
  inbox. The verify-code success step and the final reset success response are
  therefore implemented and reviewed but **not exercised end-to-end with a real
  code**. Validation, wrong-code `400`, generic known/unknown responses, and the
  reset form's two-step UI were tested.
- There is no upstream JWT revocation. Signing out or changing the password
  clears cookies on this device and forces a fresh sign-in, but an already-issued
  token remains valid until it expires.
- No rate limiting on login/register/recovery endpoints (unchanged from Phase 1).
- Profile editing covers name, email, and phone only; the API has no separate
  address edit endpoint.

### Files changed in Phase 4

- `src/app/(auth)/login/page.tsx`, `src/app/(auth)/register/page.tsx`,
  `src/app/(auth)/forgot-password/page.tsx`,
  `src/app/(auth)/reset-password/page.tsx` (new, later moved into `(auth)`).
- `src/app/(store)/(protected)/account/page.tsx` (new).
- `src/app/(auth)/layout.tsx`, `src/app/(store)/layout.tsx` (new, layout
  refinement).
- `src/components/layout/auth-header.tsx` (new);
  `src/components/layout/account-menu.tsx` (new);
  `site-header.tsx` (async session read, account menu);
  `mobile-nav.tsx` (session user and account state).
- `src/app/layout.tsx` — storefront header moved to the `(store)` layout.
- `src/app/not-found.tsx`, `src/app/(store)/not-found.tsx`,
  `src/components/shared/not-found-content.tsx` — shared 404 body; storefront
  header stays on catalog 404s.
- `src/components/auth/` — shell, field, alert, password input, login, register,
  forgot, reset, change-password, profile, logout (new).
- `src/lib/auth/redirects.ts` (new), `src/lib/api/browser-client.ts` (new),
  `src/lib/forms/apply-api-error.ts` (new).
- `src/lib/validation/auth.ts` — form schemas and input types.
- `src/lib/format.ts` — `initialsOf`.
- `tests/auth.mjs` (new); `tests/run.mjs` wires it in.
- `PROJECT_STATUS.md`.

---

## Completed in Phase 5 (2026-12-03)

Phase 5 adds the cart and wishlist on top of the Phase 1 BFF and the Phase 3
cached catalogue. Stock is validated on the server before every add or quantity
change; client-side checks are UX only. No checkout, order, or payment work was
started, no Zustand store was added for server data, and no new dependency was
installed.

### Routes

| Route | File | Behaviour |
| --- | --- | --- |
| `/cart` | `src/app/(store)/(protected)/cart/page.tsx` | Signed-in cart: line items, unit and line totals, stock note, quantity stepper plus numeric input, remove, clear, empty/error/loading states. |
| `/wishlist` | `src/app/(store)/(protected)/wishlist/page.tsx` | Signed-in saved products: remove, add-to-cart, empty/error/loading states. |

Both routes live under the existing `(protected)` layout, so the server checks
the session and the proxy redirects anonymous visitors to
`/login?next=%2Fcart` or `/login?next=%2Fwishlist`. No checkout CTA is present
in Phase 5.

### BFF routes

| Route | Methods | Behaviour |
| --- | --- | --- |
| `/api/cart` | `GET`, `POST`, `DELETE` | Read cart, add a product, clear the cart. |
| `/api/cart/[productId]` | `PUT`, `DELETE` | Set an absolute quantity, remove one line. |
| `/api/wishlist` | `GET`, `POST` | Read the wishlist, add a product. |
| `/api/wishlist/[productId]` | `DELETE` | Remove a product. |

All four routes require a verified session, apply the existing Origin/Host/CSRF
checks to mutations, return safe errors, and set `Cache-Control: no-store` on
success and error responses. Product ids are validated as 24-character
ObjectIds before any upstream call, so malformed ids return `400` instead of the
upstream CastError `500`.

Add-to-cart reads the existing cart line (the upstream increments duplicate
adds), then rejects with `409` when the line is already at the available stock.
A missing product returns `404`; unreadable catalogue or stock data returns
`503`. Quantity updates reject `count > availableStock` with `409` and report
the real stock. Removing a line and clearing the cart are always allowed, even
if the product has since gone out of stock. Wishlist mutations remain
stock-agnostic.

### Server-authoritative stock rules

- `src/lib/cart/stock.ts` holds the pure, tested rules: missing product,
  unusable or negative stock, zero stock, invalid existing count, at/over-stock
  add, and above-stock update.
- `src/lib/cart/stock-server.ts` reads the product from the shared 5-minute
  `getCatalog()` snapshot and sums all matching cart lines before an add.
- The arbitrary `.max(999)` quantity cap was removed. Quantities are positive
  integers; available stock is the only upper bound.
- Checks run **before** the upstream mutation. A rejected add or update does not
  reach the upstream API, which the HTTP suite proves by asserting the
  authoritative cart is unchanged.

### Client data flow

- `src/lib/query/cart.ts` and `src/lib/query/wishlist.ts` own cart/wishlist
  server state through TanStack Query. Queries are enabled only for a signed-in
  session. Cart mutations write the authoritative response into the cache;
  wishlist mutations reconcile the returned id array and invalidate the list.
  There are no optimistic writes.
- `src/components/providers/session-provider.tsx` exposes only a boolean
  `isAuthenticated`; it never exposes the token or user identity.
- Login, registration, logout, the account-menu sign-out, and session-expiry
  redirects clear the Query cache, so one account's cart/wishlist cannot leak
  into another session.
- `HeaderActions` (desktop header) and `MobileNav` show live counts. The cart
  badge sums units (`cartItemCount`), because upstream `numOfCartItems` counts
  distinct lines; the wishlist badge uses `count`. Accessible names are
  `Cart, N items` / `Wishlist, N items`, and the count disappears at zero.
- Product cards, product detail actions, and wishlist rows call the same
  mutation hooks. Card markup was restructured so the product link is not nested
  inside another interactive control.
- Errors surface as safe toasts. A `409` stock conflict also invalidates the
  cart query in the background so the display reconciles with the server; the
  UI never keeps a rejected quantity.

### UI details

- Cart page: empty state with a browse link; per-line unit price, line total, and
  “N available in stock”; decrement/increment stepper and a numeric input;
  remove and clear; summary with total units, subtotal, and “Calculated at
  checkout”.
- Wishlist page: saved-product rows with category, brand, rating, price, stock
  label, remove, and add-to-cart; empty state with a browse link.
- Product detail shows the live unit count in the existing
  `purchase-availability-note`, disables add-to-cart at the stock limit, and
  keeps wishlist toggling independent of stock.

### Responsive and accessibility

| Width | Result |
| --- | --- |
| 375 px | Cart and wishlist stack to one column; detail purchase buttons span 328 px; related-product icon targets are 44 px; no horizontal overflow |
| 1440 px | Cart uses a two-column items/summary layout; totals align; no horizontal overflow |

Lighthouse on the production build used for the viewport checks scored
accessibility 0.97 on `/cart` and 0.96 on `/wishlist`; best-practices and SEO
were 1.00 on both. The remaining findings are in shared header/footer markup
from earlier phases: nine `color-contrast` nodes (cream/green small caps and
footer text) and three `label-content-name-mismatch` nodes (logo/account
controls). The Phase 5 cart/wishlist intro-copy contrast finding was fixed and
no longer appears.

### Verification

| Check | Result |
| --- | --- |
| `npm run typecheck` | ✅ No errors |
| `npm run lint` | ✅ No warnings/errors |
| `npm run build` | ✅ Compiled; `/cart`, `/wishlist`, and the four cart/wishlist BFF handlers present |
| `npm test` | ✅ All suites passed, including `cart-stock`, `cart-summary`, and `cart-wishlist` |
| `tests/cart-wishlist.mjs` | ✅ 8 groups: auth gate, fixtures, CSRF/validation, empty cart + lifecycle, stock enforcement, wishlist lifecycle/shape, cross-account isolation, token/internal leakage |
| Browser, signed-in cart | ✅ Add from card/detail, live badge, stepper and typed quantity update totals, over-stock input rejected and reverted, no console errors |
| Browser, wishlist | ✅ Save/remove, badge, empty and populated states, add-to-cart from wishlist, no console errors |
| Browser, guest | ✅ Signed-out badges show no count; add-to-cart redirects to `/login?next=%2Fproducts` |
| Browser, 375 px / 1440 px | ✅ Cart, wishlist, and product detail measured and screenshotted with no horizontal overflow; no console errors |
| Client storage | ✅ `document.cookie` empty to JS; no `fc_token` or JWT-shaped value in rendered HTML |
| Security headers | ✅ Final production build returns `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy` |

The in-app browser exposes no device/viewport override and refuses iframed
pages while `X-Frame-Options: DENY` is set. To measure exact mobile and desktop
layouts, the local production build was briefly started with that one header
removed, each page was loaded in a same-origin iframe at 375 × 900 and
1440 × 900, and `scrollWidth`/`clientWidth`, element geometry, and screenshots
were captured. The header was then restored, the app rebuilt, and the final
production build was rechecked with `curl` for `X-Frame-Options: DENY` and with
signed-in page smoke checks. No committed configuration change remains.

### Phase 5 limitations

- The stock snapshot is cached for five minutes. A product that sells out
  upstream can still be added until the snapshot refreshes.
- Validation is best-effort, not a reservation. There is no compare-and-set or
  atomic stock operation upstream, so two concurrent requests can both pass the
  check and oversell. This is documented in `API_MAP.md` §4.10.
- Stock is checked only when adding or changing a quantity. Existing cart lines
  are not re-validated on page load, and removing or clearing is always allowed.
- The live catalogue currently has no sold-out product, so sold-out behaviour is
  covered by unit tests rather than a real product.
- Wishlist operations are intentionally stock-agnostic.
- There is no checkout CTA, coupon, or order creation in Phase 5.

### Files changed in Phase 5

- `src/lib/cart/stock.ts`, `src/lib/cart/summary.ts`,
  `src/lib/cart/stock-server.ts` (new).
- `src/lib/api/cart.ts`, `src/lib/api/wishlist.ts` (new upstream wrappers);
  `src/types/api.ts` (`WishlistMutationResponse`).
- `src/lib/validation/cart.ts` (new).
- `src/app/api/cart/route.ts`, `src/app/api/cart/[productId]/route.ts`,
  `src/app/api/wishlist/route.ts`, `src/app/api/wishlist/[productId]/route.ts`
  (new).
- `src/lib/query/cart.ts`, `src/lib/query/wishlist.ts`,
  `src/lib/query/action-errors.ts`, `src/lib/query/keys.ts` (new);
  `src/components/providers/session-provider.tsx` (new).
- `src/app/(store)/layout.tsx` (session provider);
  `src/app/(store)/(protected)/layout.tsx` and `src/proxy.ts` (protected
  redirects and `x-freshcart-path`).
- `src/components/cart/product-card-actions.tsx`,
  `src/components/catalog/product-purchase-actions.tsx`,
  `src/components/shared/product-card.tsx` (new/updated actions),
  `src/components/layout/header-actions.tsx`,
  `src/components/layout/site-header.tsx`,
  `src/components/layout/mobile-nav.tsx` (live badges).
- Auth cache clearing: `login-form.tsx`, `register-form.tsx`,
  `logout-button.tsx`, `account-menu.tsx`.
- `src/app/(store)/(protected)/cart/page.tsx`,
  `src/app/(store)/(protected)/wishlist/page.tsx`,
  `src/components/cart/cart-view.tsx`,
  `src/components/wishlist/wishlist-view.tsx` (new).
- `tests/cart-stock.test.mjs`, `tests/cart-summary.test.mjs`,
  `tests/cart-wishlist.mjs` (new); `tests/run.mjs`; `tests/smoke.mjs`
  (assertion label).
- `API_MAP.md` (verified cart/wishlist responses and §4.10 stock limits);
  `PROJECT_STATUS.md`.

---

## Completed in Phase 6 (2026-12-04)

### Scope

- Protected `/checkout` and `/allorders` routes.
- Checkout review: cart lines, units, subtotal, clearly labelled tax
  `20 EGP` and shipping `100 EGP` estimates, and an estimated total.
- Read-only saved-address picker plus a validated shipping form.
- Cash on delivery through a BFF route; card payment through a BFF-created
  Stripe Checkout session and browser redirect.
- Payment return/cancel handling on `/allorders` and `/cart`.
- Newest-first order history with payment and delivery summaries. Full order
  details remain Phase 7.

### Routes and UI

- `src/app/(store)/(protected)/checkout/page.tsx`,
  `src/components/checkout/checkout-view.tsx`.
- `src/app/(store)/(protected)/allorders/page.tsx`,
  `src/components/orders/orders-view.tsx`.
- `src/components/cart/cart-view.tsx` — checkout CTA and a cancel/incomplete
  card-payment notice.
- `src/components/layout/account-menu.tsx` — “Your orders” link.

### BFF routes

| Route | Behaviour |
| --- | --- |
| `GET /api/addresses` | Session token → upstream addresses; read-only; `no-store` |
| `GET /api/orders` | Session user id → upstream user orders; ownership-filtered; newest first; `no-store` |
| `POST /api/checkout/cash` | Same-origin + validated address + stock preflight + process-local lock; `201 { order }` |
| `POST /api/checkout/session` | Same-origin + validated address + stock preflight + lock; returns `{ url, marker }` where `marker` is the signed v2 envelope |
| `POST /api/checkout/marker` | Same-origin + session; verifies a client-supplied marker against the verified session user; returns only `{ status }` (`none`, `valid`, `invalid`, `unavailable`); `no-store` |
| `POST /api/orders/confirmation` | Builds the session-scoped recent-paid candidate set first, then verifies the marker; returns only state plus the user's own orders |

Security properties:

- Identity, cart id, and user id always come from the verified session; the
  client supplies neither.
- Origin/CSRF validation is reused from `src/lib/api/bff.ts`.
- Production return origin is the canonical `APP_URL`, never the request Host.
- Stripe URLs must be `https` on `stripe.com`/`*.stripe.com` with no credentials;
  success/cancel URLs must exactly match `<APP_URL>/allorders` and
  `<APP_URL>/cart` (no query, hash, or trailing slash).
- The Stripe URL is returned only for the redirect and is never logged or
  persisted.
- Order history is filtered by the populated owner id as defence in depth; the
  global all-orders endpoint is never called.
- Errors use safe messages and never include tokens, upstream internals, or
  session URLs. Authenticated responses are `no-store`.
- Checkout correlation uses a signed v2 envelope
  (`{ version, createdAt, sequence, attempts[], signature }`) with a dedicated
  server-only HMAC key (`CHECKOUT_CORRELATION_SECRET`). Production fails closed
  when it is missing or shorter than 32 characters. The signature covers the
  authenticated user id, the envelope metadata, and every attempt in order; the
  browser receives only the signature, never the key. At most five attempts are
  retained, and an invalid or stale envelope is discarded rather than re-signed.

### Payment and duplicate-submission rules

- A Stripe redirect never counts as payment confirmation.
- The independent recent-paid guard always runs first, from the complete
  session-scoped order list and the server clock. Two or more recent paid card
  orders (30-minute window plus five minutes of clock skew) → `ambiguous`; no
  order is selected. A missing, rolled-back, forged, wrong-user, or unverifiable
  marker cannot hide a second paid order or produce `confirmed`.
- A card order counts as `confirmed` only when `paymentMethodType === "card"`
  and `isPaid === true`, inside the latest attempt's match horizon
  (`startedAt - 5 min … startedAt + 2 min poll + 10 min grace`), the cart
  fingerprint matches, the order has a readable `_id`, and the upstream clock
  was trusted for every attempt.
- The marker is client-controlled and is never trusted directly. The BFF
  verifies its envelope HMAC and the signed user id against the verified
  session; order lookup and evaluation happen in `POST /api/orders/confirmation`.
  A structurally invalid, legacy, or extra-key marker is rejected by the strict
  route schema with `400 validation_error` before evaluation. A structurally
  valid marker with a bad signature (tampered, forged, or wrong-user), or a
  future-dated, rolled-back, or expired marker, returns `unconfirmed` (or
  `ambiguous` when the paid-order guard applies) and never `confirmed`.
- Correlation states: `none`, `confirmed`, `pending`, `ambiguous`, `unconfirmed`.
  - `confirmed` wording is “A unique paid order matching this checkout was
    found” and is described as a high-confidence heuristic, not proof of
    Stripe-session identity.
  - No marker + one recent paid order → `marker_required`.
  - No marker + no paid order → `no_marker` / `none`.
  - No paid order → `pending` for up to two minutes, then `unconfirmed`.
  - Unpaid card order → `pending`.
  - Missing, unparseable, or badly skewed upstream `Date` falls back to the app
    clock and cannot confirm.
  - A paid order with a missing/malformed/future `createdAt` is reported as
    `unreadable_order_time`; a paid order without an `_id` is
    `missing_order_id`. Neither is silently treated as absent.
  - The multiple-paid-order condition takes precedence over unreadable
    timestamps: two or more readable recent paid orders are `ambiguous` even if
    another paid order has an unreadable `createdAt`. With fewer than two
    readable paid orders, an unreadable paid order is `unreadable_order_time`.
  - A recent paid order matching the cart but created before the latest
    attempt's window → `order_before_attempt`; a window/cart mismatch →
    `fingerprint_mismatch`.
  - `CHECKOUT_REQUEST_DEADLINE_MS` may shorten the 45-second request deadline
    (clamped to 1–45 seconds); production uses the 45-second default.
- The tab-scoped marker stores only the signed v2 envelope (at most five
  attempts with `startedAt`, clock source, fingerprint, item count, subtotal,
  server `issuedAt`, plus envelope metadata and signature) in `sessionStorage`;
  no session URL or token. Legacy v1 entries are removed.
- Because `sessionStorage` is shared by every account that uses the same tab,
  the browser never decides marker ownership. `POST /api/checkout/marker`
  verifies the envelope against the authenticated session user, and the
  previous-attempt warning, cart notice, and orders panel only use a marker the
  server reported `valid`. A marker that fails verification (another account,
  tampered, stale) is hidden for the current account but **not deleted**, so the
  rightful owner can recover an unresolved attempt after switching back. If
  ownership cannot be checked (`unavailable`, network error), the warning is
  kept as a fail-safe; the server still rejects the marker during session
  creation and confirmation.
- The verification hook revalidates whenever the server-rendered session
  fingerprint changes (login, logout, account switch, session replacement) and
  on focus/visibility changes, without exposing the token or user id to client
  JavaScript.
- Client polling stops after the actual elapsed polling cap, measured with
  `performance.now()`, not a marker timestamp.
- A previous card attempt owned by the current session forces an explicit “I
  have checked my orders” step before another session can be created.
- Checkout session and COD creation are never retried automatically.
- Timeout, network error, `5xx`, or unreadable success bodies map to
  `session_outcome_unknown` / `order_outcome_unknown`; the UI says creation or
  payment status could not be confirmed and never claims the user was not
  charged.

### Locking limits

- The checkout lock is per process, keyed by user, with a 60-second TTL and a
  unique acquisition token. COD and card-session creation share the same key,
  so they cannot run concurrently for one account.
- A stale request cannot release a newer lock.
- Ambiguous outcomes (timeout, network error, `5xx`, unreadable success body)
  retain the lock until expiry so a rapid retry cannot create a duplicate while
  the upstream may still be completing the first operation.
- Checkout routes use a hard 45-second total deadline, shorter than the 60-second
  lock TTL. When it fires, the upstream call is aborted and the outcome is
  treated as unknown; the upstream may still have completed the operation.
- TTL expiry only frees the key; it does not cancel or stop the upstream
  operation that held it.
- The lock is best-effort duplicate reduction, not an idempotency guarantee.
  Replicas, serverless instances, and separate processes have independent locks.

### Verification

| Check | Result |
| --- | --- |
| `node node_modules/typescript/bin/tsc --noEmit` | ✅ No errors |
| `node node_modules/eslint/bin/eslint.js .` | ✅ No warnings/errors |
| `node node_modules/next/dist/bin/next build` | ✅ Compiled; `/checkout`, `/allorders`, and the Phase 6 BFF routes present |
| `node tests/run.mjs` | ✅ All suites passed, including the unit, live-upstream, synthetic-confirmation, missing-secret, and deadline suites |
| Build fingerprint | ✅ `.next/test-build-stamp.json` covers root config/entry files, `src/**`, `public/**`, env files, and build-time `NEXT_PUBLIC_*`/`NODE_ENV`; a missing/stale stamp rebuilds, and `--build` forces it |
| `tests/checkout-unit.test.mjs` | ✅ Fingerprints, v2 envelope append/trimming (max five), all correlation states, clock skew/fallback, HMAC signing/verification, wrong-user/tampered/rolled-back/forged markers, missing production secret, future/stale timestamps, missing order id, malformed/future order times, `multiple_paid_orders` precedence over unreadable timestamps, `marker_required`/`order_before_attempt`, 30-minute boundary, Stripe URL and return-URL validation |
| `tests/checkout-confirmation-ui.test.mjs` | ✅ Confirmation panel view-state precedence, failed-check error mode, explicit retry wiring, dismissal preserving the marker (no `clearCheckoutMarker` in the orders view), the pure re-entry warning/block helper (including a hidden wrong-user marker not blocking a new checkout), and source contracts that the three views use the ownership hook |
| `tests/auth-validation.test.mjs` | ✅ Pure registration phone (exactly 11 digits; rejects 10/12 digits, `+`, spaces, hyphens, letters, surrounding spaces, and Arabic-Indic digits), password classes (upper/lower/digit/special with whitespace excluded), 8/72 boundaries, reset/change parity, and login compatibility with older passwords |
| `tests/checkout-marker-owner.mjs` | ✅ Route-level ownership: owner → `valid`; another account → `invalid` while the owner still recovers it; a legitimate new checkout discards the wrong-user marker; no marker → `none`; tampered/malformed → invalid/400; auth, origin, and method guards; the signature is never echoed |
| `tests/checkout-lock.test.mjs` | ✅ Shared per-user key (COD/card contention), concurrency rejection, token isolation, TTL replacement, stale-token release safety, ambiguous-outcome retention, deadline shorter than TTL, deadline override clamping |
| `tests/checkout-failures.test.mjs` | ✅ Known vs unknown classification for both flows; post-mutation lock-retention decisions |
| `tests/checkout-orders.mjs` | ✅ Guest redirects, auth gates, CSRF, validation, addresses, v2 session envelope/append, server-evaluated confirmation, tampered/future/forged/wrong-user marker rejection, no order/cart change, sequential + concurrent duplicate protection, COD/card shared-lock contention, COD totals/cart clearing, newest-first ownership-filtered history, no token/URL/internal leakage |
| `tests/checkout-confirmation.mjs` | ✅ Route-level synthetic cases: no marker + 2 paid → `ambiguous`; rolled-back marker + 2 paid → `ambiguous`; invalid signature + 2 paid → `ambiguous`; no marker + 1 paid → `marker_required`; no marker + 0 paid → `no_marker`; ownership filtering; valid marker + 1 matching paid order → `confirmed` with the serialized matched order; length-based and chunked oversized bodies → `413` before any order lookup |
| `tests/checkout-missing-secret.mjs` | ✅ Missing secret + 2 paid → `ambiguous` (guard first); forged marker + 2 paid → `ambiguous`; no paid → `verification_unavailable`; marker ownership → `unavailable` (never `valid`) |
| `tests/checkout-deadline.mjs` | ✅ Post-mutation session/cash timeouts retain the lock; pre-mutation timeout releases it; no Stripe URL leakage |
| Browser, 375 px / 1440 px | ✅ Guest redirects, checkout form, COD success, Stripe redirect/cancel, order history, duplicate-submit feedback, no horizontal overflow, no console errors (details below) |

The in-app browser exposes no viewport override. To measure exact mobile and
desktop layouts, the production build was briefly started with
`X-Frame-Options: SAMEORIGIN`, and `/checkout`, `/allorders`, and `/cart` were
loaded in a same-origin iframe at 375 × 900 and 1440 × 900. Measured results:

- 375 px: `scrollWidth === clientWidth` on all three pages; checkout and cart
  grids resolve to one 328 px column with the summary stacked below.
- 1440 px: no horizontal overflow; checkout and cart resolve to
  `832px 352px` with the summary on the right; order history stays full width.

The header was then restored to `DENY`, the app rebuilt, and the final
production build rechecked for `X-Frame-Options: DENY` and the other security
headers. No committed configuration change remains. Browser console errors
were empty on all three pages.

Functional browser checks on the final build: guest `/checkout` and
`/allorders` redirect to `/login?next=…`; COD creates one order, clears the
cart, and shows the authoritative `E£269` total; two rapid submits produced one
network call and one order; a simulated network failure showed “Order creation
could not be confirmed”, created no order, and left the cart intact; a real
Stripe session was created and then abandoned via `/cart` without payment, with
the cart intact and no order created; `/allorders` showed the pending
confirmation state and the re-entry warning blocked a second card attempt until
explicitly acknowledged; no token, Stripe session URL, or `success_url` /
`cancel_url` appeared in HTML, order responses, or `sessionStorage`.

### Phase 6 limitations / unverified behaviour

- No real Stripe test payment was performed. Webhook processing, `isPaid: true`
  card orders, post-payment cart clearing, and card-order address persistence
  are unverified.
- Payment confirmation is server-evaluated and HMAC-protected, but remains a
  heuristic based on user, time window, cart fingerprint, and uniqueness; it
  cannot prove which Stripe session produced an order.
- **30-minute boundary limitation:** the recent-paid candidate set is anchored
  to the last 30 minutes (plus five minutes of skew). A paid order from an
  earlier attempt that is older than that window is excluded, so a duplicate
  payment whose paid orders straddle the boundary may not be detected. The
  window is as wide as the marker lifetime to reduce, not eliminate, this gap.
  Missing, rolled-back, forged, or secret-unavailable markers cannot hide a paid
  order that is inside the window.
- Duplicate protection is process-local only. The shared COD/card lock and
  ambiguous-outcome retention reduce duplicates within one process; there is no
  distributed lock or upstream idempotency key, so replicas can still duplicate.
- If a checkout request exceeds the 45-second deadline, the BFF treats the
  outcome as unknown and keeps the lock until expiry. The upstream may still
  have created the order or Stripe session.
- Address creation/editing was added in Steps 6–7; the checkout picker now links to the account address book. The upstream still has no address edit or default endpoint.
- Order detail, cancellation, and delivery actions remain Phase 7.
- Tax and shipping are displayed as estimates; the upstream order total is
  authoritative.

### Files changed in Phase 6

- `src/types/api.ts` (checkout/orders BFF types).
- `src/lib/validation/checkout.ts`.
- `src/lib/orders/checkout.ts`, `src/lib/orders/correlation-signature.ts`,
  `src/lib/orders/lock.ts`, `src/lib/orders/failures.ts`,
  `src/lib/orders/server.ts`, `src/lib/orders/checkout-marker.ts`.
- `src/lib/config/env.ts` (`CHECKOUT_CORRELATION_SECRET`).
- `src/lib/api/client.ts` (`apiRequestWithMeta`), `src/lib/api/orders.ts`,
  `src/lib/api/addresses.ts`, `src/lib/api/cart.ts` (abort signal support).
- `src/lib/query/orders.ts`; `src/lib/query/keys.ts` (reused existing keys).
- `src/app/api/orders/route.ts`, `src/app/api/orders/confirmation/route.ts`,
  `src/app/api/addresses/route.ts`,
  `src/app/api/checkout/cash/route.ts`,
  `src/app/api/checkout/session/route.ts`.
- `src/app/(store)/(protected)/checkout/page.tsx`,
  `src/app/(store)/(protected)/allorders/page.tsx`.
- `src/components/checkout/checkout-view.tsx`,
  `src/components/orders/orders-view.tsx`.
- `src/components/cart/cart-view.tsx`,
  `src/components/layout/account-menu.tsx`.
- `tests/checkout-unit.test.mjs`, `tests/checkout-lock.test.mjs`,
  `tests/checkout-failures.test.mjs`, `tests/checkout-orders.mjs`,
  `tests/checkout-confirmation.mjs`, `tests/checkout-missing-secret.mjs`,
  `tests/checkout-deadline.mjs`, `tests/mock-upstream.mjs`;
  `tests/run.mjs` (build fingerprint/stamp, `--build`, synthetic orchestration).
- `eslint.config.mjs` (ignore generated `tests/.tmp`).
- `API_MAP.md` (§2.10 statuses, §2.11 BFF contract, §4.5 payment lifecycle);
  `PROJECT_STATUS.md`.

---

## Completed in Phase 7 (Steps 1–5, 2026-12-06)

### Scope

- Steps 1–3: server-rendered order detail with an ownership-filtered read, a
  calculated subtotal, read-only manual refresh, and `noindex` on both order
  routes.
- Step 4: profile management at `/account` using `PUT /users/updateMe/` with
  name, email, and phone validation on both the client and the BFF.
- Step 5: password change at `/account` using `PUT /users/changeMyPassword`,
  with 8–72 character validation, uppercase/lowercase/number/special-character
  requirements (whitespace excluded from "special"), confirmation matching, and a
  replacement session token. Login stays minimal so pre-existing passwords still
  work.
- Address book (Steps 6–7) and Phase 8 remain out of scope for this pass.

### Routes and behaviour

- `GET /api/account` still derives the user from the verified token. The
  profile hint is refreshed after a successful update and carries display
  name/email/phone only.
- `PUT /api/account` omits an unchanged email (compared case-insensitively)
  because the upstream returns `400 "E-mail already in use"` for it. A request
  whose fields are all unchanged returns the current session without calling
  upstream.
- `PUT /api/auth/change-password` verifies the current password upstream,
  re-signs-in with the new password to obtain a complete token, and falls back
  to the token returned by `changeMyPassword` if that extra call fails.
- `/account` renders the profile and password forms through the existing BFF;
  no JWT or password ever reaches client JavaScript.

### Security boundary

- `SessionUser.id` and `SessionUser.role` always come from a verified JWT.
  `role` is never taken from the mutable `updateMe` response or the display
  cookie.
- The HttpOnly `fc_user` display hint is applied only when its `id` matches the
  verified token id. A matching hint may override the display name, email, and
  phone; it can never change identity, role, email ownership, or permissions.
- A failed upstream profile or password call is mapped through
  `handleRouteError` to a generic `502`; raw upstream messages, passwords,
  tokens, and request bodies are not logged or returned.
- Profile fields cannot be cleared (no empty-email/empty-phone action); an empty
  input means "leave unchanged".

### Known limitation

- The upstream has no JWT revocation endpoint. Changing a password replaces
  this device's cookie and re-authenticates, but previously issued tokens stay
  valid until they expire. No logout-all-sessions feature is claimed.

### Verification

- New synthetic suite `tests/profile-password.mjs` against the extended mock
  upstream: successful profile update and hint refresh, unchanged-email
  omission (plus a direct-upstream proof that the workaround is required),
  invalid profile input, safe upstream profile failure, hint/identity/role
  separation, password success with a replacement token, wrong current
  password, length and confirmation validation, safe upstream password failure,
  and source checks for secret logging.
- Safe live account suites (`--live-account-only`: smoke, security, auth) pass;
  no cart, checkout, Stripe, or COD records are created by this mode.
- TypeScript, ESLint, the production build, and the full synthetic suite pass.

### Files

- `src/app/api/account/route.ts`,
  `src/app/api/auth/change-password/route.ts`.
- `src/lib/auth/session.ts`, `src/lib/auth/cookies.ts`,
  `src/lib/auth/constants.ts`, `src/lib/validation/auth.ts`,
  `src/lib/api/auth.ts`, `src/types/api.ts`.
- `src/components/auth/profile-form.tsx`,
  `src/components/auth/change-password-form.tsx`.
- `src/app/(store)/(protected)/allorders/[id]/page.tsx` and the order
  presentation helpers from Steps 1–3.
- `tests/mock-upstream.mjs`, `tests/profile-password.mjs`, `tests/run.mjs`
  (synthetic registration and the safe `--live-account-only` mode).

---

## Completed in Phase 7 (Steps 6–7, 2026-12-07)

### Scope

- Account address book at `/account#addresses`: list, add, and remove saved
  addresses.
- Shared address query used by both the address book and the checkout picker.
- Account-menu link to `/account#addresses`.
- No address editing or default-address selection; the upstream has no
  endpoint for either.

### Routes and behaviour

- `POST /api/addresses` validates the full payload before calling
  `POST /v1/addresses`, then returns the updated list.
- `DELETE /api/addresses/:id` validates the id as a 24-hex ObjectId, loads the
  session user's list, and confirms ownership before calling upstream.
- Both mutations write the returned list into `queryKeys.addresses` and
  invalidate the same key, so the account view and checkout stay synchronized
  without a reload.
- The address form uses the shared validation rules (optional trimmed name,
  details 5–200, phone regex, city 2–60). Field errors from the BFF are mapped
  back onto the form.
- Loading skeletons, a retryable list error, an empty state, success alerts, a
  remove confirmation dialog, and pending/disabled states are implemented.
- Checkout still fills the shipping form from a saved address; its old
  “read-only” note is replaced by a link to the address book.

### Security boundary

- Identity and ownership come only from `requireSession`; no client user id is
  accepted.
- `assertSameOrigin` protects both mutations; every response is `no-store`; the
  POST body is capped at 8 KB.
- A malformed id is rejected with `400`. A non-owned or absent id is `404` and
  never reaches the upstream DELETE.
- If the ownership lookup fails, the route fails closed with `502` and does not
  call DELETE.
- The BFF never treats upstream success as proof that a specific address was
  deleted, because the upstream returns success for non-owned and absent ids.
- Raw upstream messages, tokens, and request bodies are never returned or
  logged.

### Known limitations

- No address edit or default-address action exists upstream, so none is offered.
- The ownership pre-check is not atomic. A concurrent delete by the owner can
  turn the upstream call into a successful no-op; the end state is still that
  the address is gone.
- The live suite cannot observe whether the upstream DELETE was called for a
  non-owned id; the synthetic suite proves that with counters. The live suite
  proves the `404` and that the owner's address survives.

### Verification

- New pure suite `tests/address-unit.test.mjs`: trimming, optional name,
  required fields, length/phone boundaries, and ObjectId parsing.
- New synthetic suite `tests/address-book.mjs`: auth gates, CSRF, JSON/size
  guards, invalid payloads never reaching upstream, add/list/remove, owner
  scoping, cross-account `404` with no upstream DELETE, malformed/absent ids,
  safe `502` mappings, and source contracts.
- New safe live suite `tests/address-live.mjs` (run under
  `--live-account-only`): empty disposable baseline, unique marker, exact-id
  verification, cross-account isolation, owner removal, and `finally` cleanup
  of only the captured id. No COD order or Stripe session is created.
- TypeScript, ESLint, the production build, the synthetic suite, and the live
  address suite pass.

### Files

- New: `src/lib/validation/addresses.ts`, `src/lib/addresses/server.ts`,
  `src/lib/query/addresses.ts`,
  `src/components/account/address-book.tsx`,
  `src/app/api/addresses/[id]/route.ts`, `tests/address-unit.test.mjs`,
  `tests/address-book.mjs`, `tests/address-live.mjs`.
- Modified: `src/lib/api/addresses.ts`, `src/app/api/addresses/route.ts`,
  `src/types/api.ts`, `src/lib/query/orders.ts`,
  `src/lib/orders/server.ts`,
  `src/app/(store)/(protected)/account/page.tsx`,
  `src/components/layout/account-menu.tsx`,
  `src/components/checkout/checkout-view.tsx`, `tests/mock-upstream.mjs`,
  `tests/run.mjs`, `API_MAP.md`, `PROJECT_STATUS.md`.

---

## Completed in Phase 8 (2026-12-07)

### Scope

Final audit and approved finalization only. No features, dependencies, or
security architecture were added or redesigned. The audit confirmed that the
assignment features are implemented and that remaining gaps were documentation,
protected-page indexing, and test-script safety.

### Documentation

- Replaced the stale Phase 1 `README.md` with the completed project: actual
  stack, implemented features, real routes and structure, accurate environment
  behaviour, setup, scripts, safe/live test modes, security overview, upstream
  limitations, and Stripe status.
- Rewrote `PROJECT_PLAN.md` to the completed state: real BFF map, real page map
  (`/allorders`, `/allorders/[id]`, `/account#addresses`), actual directories,
  finished phases, and corrected environment variables.
- Updated `API_MAP.md`: replaced planning statuses with implemented/not-used
  statuses, documented `/api/health`, documented safe and live test modes, and
  separated COD order creation from completed card payment.
- Aligned `.env.example` comments and ordering with the real precedence:
  `APP_URL` canonical and required in production; `NEXT_PUBLIC_APP_URL` a
  development fallback only.
- Updated this file with Phase 8 evidence, refreshed known issues, and the
  final decision log.

### Protected-page indexing

- The `(protected)` layout now exports
  `robots: { index: false, follow: false }`, covering `/account`, `/cart`,
  `/checkout`, `/wishlist`, `/allorders`, and `/allorders/[id]`.
- The order pages keep their explicit `robots` metadata; Next.js shallow merge
  keeps the same effective value.
- `tests/order-detail.mjs` section A2 now asserts `noindex` and `nofollow` on
  every protected route and re-checks the order detail page.

### Test safety

- `npm test` now runs `node tests/run.mjs --synthetic-only`, which never
  registers accounts, mutates carts/wishlists, creates COD orders, or creates
  Stripe sessions.
- Added explicit scripts: `test:synthetic`, `test:build`, `test:live`, and
  `test:live:account`.
- The full live suite still exists and still creates real COD records and Stripe
  sessions when run explicitly. `SKIP_COD_ORDERS=1` remains supported.
- No test was removed or weakened.

### Targeted comments

- `src/components/checkout/checkout-view.tsx` explains why correlation and
  re-entry gating block a second card attempt.
- `tests/run.mjs` explains the test modes and why the build fingerprint includes
  source and public environment values.
- The protected layout explains why authenticated pages are `noindex`.

### Verification

- `node node_modules/typescript/bin/tsc --noEmit` → exit 0.
- `node node_modules/eslint/bin/eslint.js .` → exit 0.
- `node tests/run.mjs --synthetic-only` → production build plus all unit,
  mock-upstream, fail-closed, failure, confirmation, order-detail,
  profile/password, and address-book suites passed, including the new
  protected-route `noindex` assertions.
- `node tests/run.mjs --build --synthetic-only` → forced production build and
  all synthetic suites passed.
- Live suites were not re-run in Phase 8 because the finalized changes affect
  documentation, metadata, comments, and test defaults only. Prior
  `--live-account-only` and full live evidence remains valid.

### Files changed in Phase 8

- `README.md`, `PROJECT_PLAN.md`, `PROJECT_STATUS.md`, `API_MAP.md`,
  `.env.example`, `package.json`.
- `src/app/(store)/(protected)/layout.tsx`,
  `src/components/checkout/checkout-view.tsx`.
- `tests/run.mjs`, `tests/order-detail.mjs`.

### Remaining limitations

- Completed Stripe test-mode payment, webhook processing, `isPaid: true` card
  orders, and post-payment cart clearing remain unverified; session creation is
  verified only.
- Session verification outages on protected pages redirect to `/login` rather
  than rendering an availability error.
- No committed browser/axe automation; responsive, keyboard, and contrast checks
  remain manual.
- CSP, HSTS, `X-Powered-By`, and BFF rate limiting remain documented backlog,
  not Phase 8 work.

---

## Verified API behaviour (summary)

- Auth header is `token`, not `Authorization: Bearer`.
- JWT lifetime is 90 days.
- `GET /auth/verifyToken` → `{ message: "verified", decoded: { id, name?, role?, iat, exp } }`.
- Tokens from `changeMyPassword` contain only `{ id, iat, exp }`.
- Cart v2 and v1 share the same cart; v2 is used.
- Cash order: `POST /api/v2/orders/:cartId` → `201`, cart cleared.
- Online: `POST /api/v1/orders/checkout-session/:cartId?url=<origin>` → Stripe URL; success/cancel URLs are fixed to `<origin>/allorders` and `<origin>/cart`.
- Stripe Checkout **session creation** is verified; a completed test-mode payment, webhook processing, and `isPaid: true` card orders are not.
- Order pricing observed: flat 20 EGP tax + 100 EGP shipping.
- Products: 56; brands: 54; subcategories: 60; categories: 10.
- API maximum `limit` is 50.

---

## Known API limitations / workarounds

| Limitation | Impact | Workaround | Status |
| --- | --- | --- | --- |
| `keyword` search always returns 0 | Search cannot use the API | BFF caches the real catalog and filters server-side | ✅ Implemented |
| `/orders/user/:id` requires no auth | Data leak | BFF derives id from verified JWT; never accepts client id | ✅ Implemented |
| `/orders/:id` has no ownership check | Data leak | BFF compares `order.user._id` to session id; 404 on mismatch | ✅ Implemented |
| `/orders` returns all users' orders | Data leak | Never called | ✅ Avoided |
| No profile endpoint | Account info split | HttpOnly metadata cookie + `verifyToken` | ✅ Implemented |
| `updateMe` rejects unchanged email | Profile form error | Omit unchanged email in BFF | ✅ Implemented |
| No address update endpoint | Can only add/remove | Add/remove UI; no fake edit | ✅ Implemented (Steps 6–7) |
| `POST /addresses` has no validation | Blank/partial addresses can be created | BFF validates every field before upstream | ✅ Implemented |
| `DELETE /addresses/:id` reports success for non-owned/absent ids | Upstream success is not proof of deletion | BFF checks the session list first; 404 without DELETE | ✅ Implemented |
| No valid coupon documented | Coupon UI untestable | Coupons excluded | ✅ Excluded |
| Card payment not end-to-end tested | Cannot verify paid card order | Verify session URL/redirect, correlate paid orders, document limits honestly | ✅ Implemented; completion unverified |
| Checkout return URLs fixed | Must own `/allorders` and `/cart` | Both routes implemented; `/allorders` correlates and polls | ✅ Implemented |
| Product images/titles repeat | Cards must key by `_id` | Use `_id`, `imageCover` | ✅ Implemented (Phase 2) |
| Logout cannot revoke JWTs | A copied token stays valid until expiry | Clear cookies client-side; document limitation | ✅ Documented |
| Password-reset email cannot be read in this environment | The verify-code success step is not exercised with a real emailed code | Two-step UI and BFF implemented; validation/error/generic paths tested; the email step stays manual | ⚠️ Manual step |

---

## Pending work

None. All eight phases are complete. The final verification evidence is recorded
below and in the Phase 8 section. A completed Stripe test payment and the
password-reset email step remain environment-limited manual checks, not
outstanding implementation work.

---

## Known issues

No blocking issues. Typecheck, lint, production build, and the synthetic test
suite pass. Phase 3 catalog rendering, Phase 4 auth/session flows, and Phase 5
cart/wishlist flows were checked in a production build at mobile and desktop
widths with no application console errors.

Non-blocking hardening intentionally left out of the implementation (from the
security review; documentation only in Phase 8):

- No BFF rate limiting on login/register/password-reset endpoints.
- No CSP or HSTS header yet; `X-Powered-By` is still emitted.
- Logout/password change cannot revoke an already-issued upstream JWT (the API
  has no revocation endpoint); cookies are cleared and the limitation is
  documented.
- Cart stock validation is best-effort over a five-minute snapshot; concurrent
  requests are not atomic and no stock is reserved. See `API_MAP.md` §4.10.
- Header badges hydrate from query data, so a signed-in first paint shows no
  count until `/api/cart` and `/api/wishlist` resolve.
- Shared header/footer markup still has Lighthouse contrast and
  label/content-name findings from earlier phases; Phase 5 pages introduced none
  after the intro-copy fix. No committed axe/contrast automation exists.
- **Session-outage UX:** `getSession()` converts verification errors into
  `null`, so an upstream outage on a protected page redirects to `/login`
  instead of rendering an availability error. BFF routes correctly return `502`.
  This fail-closed redirect is intentional and documented rather than redesigned.
- Real browser interaction is verified manually per phase; there is no committed
  Playwright/browser E2E suite. HTML/HTTP suites cover rendered output.
- The reset-code email step cannot be automated here; it is documented as a
  manual verification step.
- Checkout payment confirmation is a heuristic, not proof of Stripe-session
  identity; duplicate protection is process-local only. Real card payment,
  webhook processing, `isPaid: true` card orders, and post-payment cart clearing
  remain unverified. See `API_MAP.md` §4.5 and the Phase 6 limitations.
- Detail 404s rely on `notFound()` inside `generateMetadata`. The persistent
  `tests/catalog-http.mjs` suite guards the six status codes, streaming metadata,
  and reviews `Suspense` streaming so a framework upgrade cannot silently regress
  them.

Test data created during verification lives on the shared Route API under
disposable accounts and is not part of this repository. Tests generate their own
accounts/passwords at runtime. No real credentials or tokens are stored in the
repo, test files, or logs.

The default `npm test` is synthetic-only. The full live suite
(`node tests/run.mjs` / `npm run test:live`) registers accounts, mutates
cart/wishlist data, creates COD order records, and creates Stripe sessions; it
must be run deliberately. See `README.md` for every mode.

---

## Decisions log

1. **Isolated app folder** — `freshcart/` inside the existing multi-project repo.
2. **Cart v2** — complete workflow and coupon endpoint; v2 order creation; v1 checkout session accepts v2 cart id.
3. **Explicit BFF routes** — no catch-all proxy; each upstream path/method is allowlisted.
4. **Server Components for public catalog** — direct server API calls with cached catalog helpers.
5. **TanStack Query for all server state; Zustand for UI only.**
6. **HttpOnly cookies** for JWT + minimal display metadata; no localStorage tokens.
7. **Server-side auth check** in the protected layout in addition to `proxy.ts` redirects.
8. **Design direction** — deep forest green, warm cream, terracotta; Fraunces + Manrope; editorial but usable.
9. **No fake features** — coupons, order cancellation, and card-payment completion are not claimed where the API/testing cannot support them.
10. **Token replacement on password change** — re-sign-in with the new password to obtain a complete token, with a safe fallback.
11. **Catalog search over the cached snapshot** — the upstream `keyword` parameter is broken, so multi-token AND search, filters, and sorting run in the pure query engine over the real 5-minute catalogue snapshot. No per-search full-catalogue fetch.
12. **URL search params as catalog state** — server-rendered listings read params; client controls only navigate. This keeps results shareable, back/forward-safe, and avoids client-side data fetching.
13. **Targeted metadata 404s** — detail `generateMetadata` calls `notFound()` for genuinely missing ids, while `next.config.ts` leaves `htmlLimitedBots` at Next's default so normal browsers keep streaming metadata. List `loading.tsx` files remain in `(index)` groups so a list boundary cannot wrap a detail route, and the page-level `notFound()` stays as a fallback.
14. **Auth UI on the existing BFF** — client forms post JSON to the Phase 1 routes, then refresh the server tree; no token ever reaches client JavaScript and no BFF route was duplicated.
15. **Safe post-auth redirects** — `next` is accepted only as a rooted, single-slash internal path that is not another auth page; everything else falls back to `/account`.
16. **Server-side auth-page redirects** — signed-in visitors are redirected from login/register/recovery pages, and `/account` is protected by the `(protected)` layout plus a page-level session re-check.
17. **Route-group shells** — auth pages live in an `(auth)` group with a minimal brand/“Back to store” header, while storefront routes live in a `(store)` group that renders the existing `SiteHeader`. The root layout keeps only the document, providers, content wrapper, and footer, so no per-page header duplication or client-side pathname checks are needed.
18. **Server-authoritative cart stock gate** — every add and quantity change is checked against the cached catalogue before the upstream mutation. Missing products return `404`, unavailable stock data `503`, and stock conflicts `409`; remove and clear stay allowed. The client never decides whether a mutation is valid.
19. **Authoritative cache writes, no optimistic cart** — cart mutations replace the query cache with the BFF response, and wishlist mutations reconcile the returned id array then invalidate. A stock conflict also invalidates the cart. This trades instant optimism for a display that always matches the server.
20. **Cart badge counts units, not lines** — upstream `numOfCartItems` counts distinct lines, which misleads shoppers when a line has several units; the header sums `count`. The wishlist badge uses the upstream `count`.
21. **Wishlist remains stock-agnostic** — saving and removing never depend on stock; stock is enforced when the saved item is actually added to the cart.
22. **No checkout in Phase 5** — the cart stops at “Calculated at checkout”; order creation, coupons, and payment belong to Phase 6.
23. **Checkout review precedes payment** — shipping and payment method are confirmed before any upstream mutation; COD and card use separate BFF routes.
24. **Payment confirmation is evidence-based and server-evaluated** — the independent 30-minute recent-paid guard runs before marker verification, so a missing, rolled-back, forged, or unverifiable marker cannot hide a second paid order. Only one paid card order in the user's own history, inside the latest attempt's bounded window with a matching cart fingerprint and a readable id, can confirm. The marker envelope is HMAC-verified against the signed user id before any attempt field is used. A redirect is never confirmation, and ambiguous or unreadable evidence is never resolved by guessing.
25. **Outcome-unknown is explicit** — timeouts, network failures, `5xx`, and unreadable success bodies are never reported as clean failures or “not charged”. The UI says creation/payment status could not be confirmed, and the lock is retained until expiry.
26. **No automatic checkout retries** — both COD and Stripe session creation require explicit user action because repeated calls can create duplicate orders or independent payable sessions.
27. **Tokenized process-local lock** — COD and card share one per-user key with a 60-second TTL, a 45-second hard request deadline, and ambiguous-outcome retention. Stale requests cannot release newer locks; the lock is not an idempotency or distributed guarantee.

---

## Next step

All phases are complete. Phase 8 finished the assignment without adding features
or redesigning the app. Remaining items are environment-limited manual checks
(completed Stripe test payment and the password-reset email step) or documented
security backlog, not implementation work.

Decisions added in Phase 8:

34. **Protected pages are noindex at the layout level** — authenticated routes
    emit `robots: { index: false, follow: false }` from the `(protected)` layout.
    The order routes keep their explicit metadata with the same value.
35. **Safe tests are the default** — `npm test` runs synthetic suites only. Live
    modes require explicit commands, and the full live suite's upstream effects
    are documented rather than hidden.
36. **Fail-closed session outage stays** — an upstream verification failure on a
    protected page still redirects to `/login`; the UX limitation is documented
    instead of redesigning authentication.
37. **Security backlog stays documentation-only** — CSP, HSTS, `X-Powered-By`,
    and rate limiting were reviewed and recorded, not implemented in Phase 8.

Decisions added in Phase 7:

31. **BFF validation is the real address gate** — the upstream accepts `{}` and
    creates blank addresses, so `POST /api/addresses` validates every field
    before calling it.
32. **Ownership is checked before DELETE** — the BFF validates the ObjectId,
    reads the session user's list, and returns `404` without calling upstream
    for a non-owned or absent id. A failed lookup fails closed.
33. **One shared address cache** — both mutations reconcile and invalidate
    `queryKeys.addresses`, preserving the existing stale time and auth
    condition so the account book and checkout picker cannot drift.

Decisions from Steps 1–5:

28. **Token-derived identity and role** — `PUT /api/account` keeps `id` and
    `role` from the verified session, never from the mutable profile response.
29. **Display hint is name-only for identity** — a hint may override display
    text only when its id matches the verified token; it can never change the
    user id, role, or authorization.
30. **Password change is a session replacement, not revocation** — the BFF
    re-authenticates and replaces the HttpOnly cookie, but the upstream has no
    JWT revocation endpoint, so old tokens expire naturally.
