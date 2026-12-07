# FreshCart

A production-minded e-commerce storefront built with Next.js 16 (App Router),
React 19, TypeScript, and Tailwind CSS v4, integrating the live
[Route E-Commerce API](https://ecommerce.routemisr.com).

The app uses a backend-for-frontend (BFF) layer so the upstream JWT never
reaches the browser. Server data is managed with TanStack Query; forms use React
Hook Form and Zod, and the UI is built from shadcn/ui primitives and Lucide
icons.

## Stack

| Concern | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router, Server Components, Route Handlers) |
| UI | React 19, Tailwind CSS v4, shadcn/ui, Lucide |
| Server state | TanStack Query |
| HTTP | Axios (server-only client) |
| Forms | React Hook Form + Zod |
| Toasts | Sonner |

## Implemented features

- **Storefront shell** — responsive header, mobile navigation, search dialog,
  session-aware account menu, cart/wishlist counters, footer.
- **Homepage** — real categories, featured products, and promotional sections.
- **Catalog** — product, category, and brand listing pages with URL-synced
  search, filters, sorting, and pagination; product detail pages with gallery,
  reviews read path, and related products.
- **Search fallback** — the upstream `keyword` parameter is broken, so the BFF
  caches the catalogue for five minutes and filters it server-side.
- **Authentication** — register, login, logout, forgot/verify/reset password,
  protected routes, and a session that is re-verified on every protected
  request.
- **Cart and wishlist** — add, quantity, remove, clear, and save-for-later flows
  with server-authoritative stock checks and live header badges.
- **Checkout** — shipping review, saved-address picker, cash on delivery, and a
  Stripe Checkout redirect for card payment.
- **Orders** — order history at `/allorders`, order detail at
  `/allorders/[id]`, and server-evaluated payment confirmation after the Stripe
  return.
- **Account** — profile update, password change, and the address book at
  `/account#addresses`.
- **States** — loading skeletons, empty states, retryable error states, and
  not-found pages across routes.

## Routes

Public routes:

| Route | Purpose |
| --- | --- |
| `/` | Homepage |
| `/products` | Product listing with search, filters, sort, pagination |
| `/products/[id]` | Product detail |
| `/categories` | Category grid |
| `/categories/[id]` | Category detail with subcategories and products |
| `/brands` | Brand grid |
| `/brands/[id]` | Brand detail with products |
| `/login`, `/register` | Authentication |
| `/forgot-password`, `/reset-password` | Password recovery |

Authenticated routes (all rendered with `noindex, nofollow`):

| Route | Purpose |
| --- | --- |
| `/cart` | Cart lines, quantity, remove, clear, summary |
| `/wishlist` | Saved products |
| `/checkout` | Address, payment method, and order summary |
| `/allorders` | Order history and Stripe return page |
| `/allorders/[id]` | Owned order detail |
| `/account` | Profile, password, address book (`#addresses`), logout |

## Project structure

```
src/
  app/
    (auth)/            login, register, forgot/reset password
    (store)/           storefront pages and the protected route group
    api/               BFF route handlers (auth, catalog, cart, wishlist,
                       addresses, orders, checkout, health)
    layout.tsx         document shell, providers, footer
    globals.css        Tailwind v4 tokens and base styles
  components/
    account/ auth/ cart/ catalog/ checkout/ home/ layout/ orders/
    providers/ shared/ ui/ wishlist/
  lib/
    addresses/ api/ auth/ cart/ catalog/ config/ forms/ logging/
    orders/ payments/ query/ validation/
  types/               API and view types derived from live responses
proxy.ts               protected-route fast-path redirects (Next 16 convention)
tests/                 unit, mock-upstream, and live suites (see below)
```

## Environment variables

Copy `.env.example` to `.env.local` and adjust it locally. `.env*` is ignored
except for `.env.example`; never commit real secrets.

| Variable | Scope | Behaviour |
| --- | --- | --- |
| `APP_URL` | server only | Canonical public origin. **Required in production**; used for Origin/Host validation and Stripe return URLs. Local development falls back to the request origin when unset. |
| `NEXT_PUBLIC_APP_URL` | public | Local-development fallback only, used when `APP_URL` is unset. Ignored in production. |
| `API_BASE_URL` | server only | Upstream Route API base URL. Defaults to `https://ecommerce.routemisr.com`. Never prefix with `NEXT_PUBLIC_`. |
| `CHECKOUT_CORRELATION_SECRET` | server only | HMAC key for checkout correlation and payment confirmation. **Required for card checkout in production** and must be at least 32 characters. Missing or short values fail closed. Generate with a cryptographically secure source, for example `openssl rand -hex 32`. |
| `CHECKOUT_REQUEST_DEADLINE_MS` | server only | Optional checkout deadline override in milliseconds. Defaults to 45 seconds. |

## Getting started

```bash
npm install
cp .env.example .env.local
npm run dev
```

On Windows PowerShell, use `Copy-Item .env.example .env.local`. Open
<http://localhost:3000>.

No additional services are required. The app talks to the public Route API, and
card checkout redirects to the upstream-hosted Stripe page.

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript with no emit |
| `npm test` | Synthetic tests only (safe; no upstream mutations) |
| `npm run test:synthetic` | Same as `npm test` |
| `npm run test:build` | Force a production build, then run synthetic tests |
| `npm run test:live` | Full suite against the live API (destructive, see below) |
| `npm run test:live:account` | Live auth, security, and address suites only |

### Test modes and upstream effects

The runner is `node tests/run.mjs`; the flags are passed straight through if
PowerShell blocks `npm`.

| Command | Upstream effects |
| --- | --- |
| `node tests/run.mjs --synthetic-only` | None. Runs unit suites plus mock-upstream HTTP suites. **Default `npm test`.** |
| `node tests/run.mjs --live-account-only` | Registers disposable accounts and exercises auth, security, and address flows. No cart, checkout, Stripe, or COD mutations. |
| `node tests/run.mjs` | Full suite. Registers accounts, mutates cart/wishlist, creates **real COD order records**, and creates Stripe Checkout Sessions. |
| `node tests/run.mjs --build --synthetic-only` | Production build, then synthetic tests. No upstream effects. |

Live suites use disposable accounts and generated passwords. The upstream has no
account-deletion endpoint, so those accounts remain on the shared training API.
Set `SKIP_COD_ORDERS=1` to keep the live checkout suite from creating COD
records (the Stripe session checks still run).

## Security architecture

- The JWT lives only in an `HttpOnly`, `SameSite=Lax`, `Secure`-in-production
  cookie. It is never returned to client JavaScript or written to logs.
- Protected pages are guarded twice: `proxy.ts` redirects unauthenticated
  visitors for fast UX, and the protected layout re-verifies the token with
  `GET /auth/verifyToken` on every request.
- The BFF is explicit and allowlisted; there is no catch-all proxy. Mutations
  validate same-origin requests and JSON bodies.
- Order reads derive the user id from the verified token and check
  `order.user._id` before returning data, because the upstream endpoints are
  over-permissive.
- Address deletion validates the id and checks ownership before calling the
  upstream, which reports success for non-owned ids.
- Cart and checkout re-validate stock server-side before mutating. Stock checks
  are best-effort over the five-minute catalogue cache and are not atomic.
- Checkout uses a signed correlation marker and a process-local per-user lock.
  Ambiguous network/timeout outcomes are reported as unknown, never as “not
  charged”, and there are no automatic retries.
- A Stripe redirect is never treated as proof of payment. Confirmation polls the
  user's own orders and only confirms when the store reports a matching paid
  card order.
- Response headers include `X-Content-Type-Options`, `X-Frame-Options`,
  `Referrer-Policy`, and `Permissions-Policy`.

Known security backlog, intentionally not implemented in this phase: no CSP or
HSTS, `X-Powered-By` is still emitted, and there is no BFF rate limiting on
login/register/password-reset. See `PROJECT_STATUS.md`.

## Upstream limitations

- `keyword` search always returns zero results; the app searches its cached
  catalogue instead.
- Order endpoints are over-permissive; ownership is enforced in the BFF.
- Cart stock is not enforced upstream; the app performs best-effort checks.
- Address create/delete have no real upstream validation or ownership feedback;
  the BFF validates and checks first.
- There is no address update endpoint, so the address book only adds and
  removes.
- Logout and password change cannot revoke an already-issued upstream JWT.
- Password-reset email delivery cannot be read in this environment, so the
  verify-code success step remains a manual check.

## Stripe status

Stripe Checkout **session creation** is verified against the live API: the BFF
returns an upstream-hosted `cs_test_...` URL once for the redirect and never
logs or persists it. The success and cancel URLs are fixed by the upstream to
`<origin>/allorders` and `<origin>/cart`, which the app implements.

A **completed test-mode card payment has not been verified**. There are no
Stripe credentials in this repository, checkout is hosted upstream, and
completing a payment would create a real upstream order. Webhook processing,
`isPaid: true` card orders, post-payment cart clearing, and card-order address
persistence remain unverified. Cash-on-delivery order creation is verified, but
it creates an order record only; it is not a financial payment.

## Documentation

- [`API_MAP.md`](./API_MAP.md) — upstream endpoint audit, BFF contract, and
  limitations.
- [`PROJECT_PLAN.md`](./PROJECT_PLAN.md) — architecture and completed phase
  plan.
- [`PROJECT_STATUS.md`](./PROJECT_STATUS.md) — verification history, decisions,
  and known issues.
