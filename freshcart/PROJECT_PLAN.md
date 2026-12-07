# PROJECT_PLAN.md — FreshCart (Route E-Commerce)

> Final state: all phases are complete. Verification history, decisions, and
> remaining limitations live in [`PROJECT_STATUS.md`](./PROJECT_STATUS.md).
> The upstream endpoint audit lives in [`API_MAP.md`](./API_MAP.md).

## 1. Goal

Build a complete, production-quality storefront with Next.js App Router,
TypeScript, Tailwind CSS, TanStack Query, Axios, React Hook Form, and Zod. It
integrates with the real Route E-Commerce API, implements the assignment’s
features, and handles the API’s documented limitations honestly rather than
faking behaviour.

## 2. Technology stack

| Concern | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router, Server Components, Route Handlers) |
| UI runtime | React 19 |
| Language | TypeScript (strict) |
| Styling | Tailwind CSS v4 |
| Components | shadcn/ui primitives |
| Server state | TanStack Query |
| HTTP | Axios (server-only upstream client) |
| Forms | React Hook Form + Zod |
| Icons | Lucide React |
| Toasts | Sonner |
| Fonts | `next/font` (Fraunces for display, Manrope for UI) |

URL search params are the source of truth for catalog state. There is no global
client store; local React state covers transient UI such as dialogs and the
mobile menu.

## 3. Architecture

### 3.1 Rendering model

- **Server Components by default.** Public catalogue pages fetch through cached
  server helpers; protected pages render a server shell and fetch user data
  through the BFF.
- **Client Components only for interactivity** — header menus, search dialog,
  filters, quantity controls, forms, cart/wishlist actions, checkout, and toasts.
- **Catalog state lives in the URL** so links are shareable and back/forward
  navigation restores search, filters, sort, and page.
- **Protected data** (cart, wishlist, addresses, orders, account) is fetched
  client-side through the BFF so it reacts to login/logout and mutations.

### 3.2 Backend-for-frontend (BFF)

The Route API remains the authentication provider. Next.js is a thin,
allowlisted proxy that:

1. Validates request bodies with Zod.
2. Verifies the session with `GET /auth/verifyToken`.
3. Sends the token in the upstream `token` header.
4. Sets and clears `HttpOnly` cookies.
5. Maps upstream errors to safe client errors.
6. Enforces order and address ownership.
7. Never returns the JWT or secrets to client code.

```
Browser (no token, HttpOnly cookies)
   │  same-origin fetch
   ▼
Next.js Route Handlers (BFF)
   │  token: <jwt> (server only)
   ▼
https://ecommerce.routemisr.com/api/v1
```

### 3.3 Session and security model

- Cookies: `fc_token` (JWT, `HttpOnly`, `SameSite=Lax`, `Secure` in production,
  90 days) and `fc_user` (display hint only, `HttpOnly`, never used for
  authorisation).
- `verifyToken` runs on every protected page and every protected BFF request.
- `proxy.ts` redirects unauthenticated visitors as a fast path; the
  `(protected)` layout repeats the check against the API.
- Mutating BFF routes validate the request origin and reject non-JSON bodies.
- `changeMyPassword` returns a new token, which the BFF writes to the cookie.
- Expired or invalid tokens clear both cookies and return `401`.
- `API_BASE_URL` and `CHECKOUT_CORRELATION_SECRET` stay server-only.
- Authenticated pages emit `noindex, nofollow` from the protected layout.

### 3.4 Data flow and state

- TanStack Query owns all server data: catalog, cart, wishlist, addresses,
  orders, reviews, and session state.
- Query keys are centralised in `lib/query/keys.ts`.
- Mutations reconcile or invalidate the affected keys. Cart mutations replace
  the cache with the BFF response; wishlist mutations reconcile the returned id
  list and invalidate.
- Login/logout clear the query cache to prevent cross-user leakage.
- Checkout and payment confirmation use server-evaluated state; no optimistic
  “paid” state exists.

## 4. BFF route map

Every upstream path and method is explicit; there is no catch-all proxy.

| Method | BFF route | Upstream | Auth |
| --- | --- | --- | --- |
| GET | `/api/health` | `GET /v1/products?limit=1` | No |
| POST | `/api/auth/register` | `POST /auth/signup` | No |
| POST | `/api/auth/login` | `POST /auth/signin` | No |
| POST | `/api/auth/logout` | — | No |
| GET | `/api/auth/session` | `GET /auth/verifyToken` | Cookie |
| POST | `/api/auth/forgot-password` | `POST /auth/forgotPasswords` | No |
| POST | `/api/auth/verify-reset-code` | `POST /auth/verifyResetCode` | No |
| POST | `/api/auth/reset-password` | `PUT /auth/resetPassword` | No |
| PUT | `/api/auth/change-password` | `PUT /users/changeMyPassword` | Cookie |
| PUT | `/api/account` | `PUT /users/updateMe/` | Cookie |
| GET | `/api/products` | `GET /products` | No |
| GET | `/api/products/[id]` | `GET /products/:id` | No |
| GET/POST | `/api/products/[id]/reviews` | `GET/POST /products/:id/reviews` | POST: Cookie |
| GET | `/api/categories` | `GET /categories` | No |
| GET | `/api/categories/[id]` | `GET /categories/:id` | No |
| GET | `/api/categories/[id]/subcategories` | `GET /categories/:id/subcategories` | No |
| GET | `/api/subcategories` | `GET /subcategories` | No |
| GET | `/api/brands` | `GET /brands` | No |
| GET | `/api/brands/[id]` | `GET /brands/:id` | No |
| GET | `/api/cart` | `GET /cart` (v2) | Cookie |
| POST | `/api/cart` | `POST /cart` (v2) | Cookie |
| DELETE | `/api/cart` | `DELETE /cart` (v2) | Cookie |
| PUT | `/api/cart/[productId]` | `PUT /cart/:productId` (v2) | Cookie |
| DELETE | `/api/cart/[productId]` | `DELETE /cart/:productId` (v2) | Cookie |
| GET | `/api/wishlist` | `GET /wishlist` | Cookie |
| POST | `/api/wishlist` | `POST /wishlist` | Cookie |
| DELETE | `/api/wishlist/[productId]` | `DELETE /wishlist/:productId` | Cookie |
| GET | `/api/addresses` | `GET /addresses` | Cookie |
| POST | `/api/addresses` | `POST /addresses` | Cookie |
| DELETE | `/api/addresses/[id]` | `GET /addresses`, then `DELETE /addresses/:id` | Cookie |
| GET | `/api/orders` | `GET /orders/user/:sessionUserId` | Cookie |
| POST | `/api/orders/confirmation` | `GET /orders/user/:sessionUserId` | Cookie |
| POST | `/api/checkout/cash` | `POST /v2/orders/:cartId` | Cookie |
| POST | `/api/checkout/session` | `POST /v1/orders/checkout-session/:cartId?url=<origin>` | Cookie |

Order detail is rendered by a Server Component that reads the session-scoped
order list through `lib/orders/server.ts`; it never calls the over-permissive
upstream order-detail endpoint.

## 5. Page map

| Route | Type | Auth | Purpose |
| --- | --- | --- | --- |
| `/` | Server | No | Homepage: hero, categories, featured, promotional sections |
| `/products` | Server + client islands | No | Listing with search, filters, sort, pagination |
| `/products/[id]` | Server + client islands | No | Gallery, details, reviews, related products |
| `/categories` | Server | No | Category grid |
| `/categories/[id]` | Server + client island | No | Category detail, subcategories, products |
| `/brands` | Server | No | Brand grid |
| `/brands/[id]` | Server + client island | No | Brand detail and products |
| `/login`, `/register` | Client | No | Authentication |
| `/forgot-password` | Client | No | Request a reset code by email |
| `/reset-password` | Client | No | Verify the code and set a new password |
| `/cart` | Client | Yes | Cart lines, quantity, remove, clear, summary |
| `/wishlist` | Client | Yes | Saved products |
| `/checkout` | Client | Yes | Address, payment method, summary |
| `/allorders` | Server + client | Yes | Order history and the fixed Stripe return page |
| `/allorders/[id]` | Server | Yes | Owned order detail |
| `/account` | Server + client | Yes | Profile, password, address book, logout |

All `(protected)` routes are `noindex, nofollow`.

## 6. Design system

| Token | Value | Use |
| --- | --- | --- |
| `--background` | `#FBF9F4` | Warm paper |
| `--primary` / `--forest` | `#123D2E` | Deep forest |
| `--secondary` | `#EFE9DC` | Subtle blocks |
| `--cream` | `#F7F3E8` | Inverse text and surfaces |
| `--terracotta` | `#B9481C` | Accent and calls to action |
| `--muted-foreground` | `#6C7268` | Secondary text |

- Display type: **Fraunces**; body/UI: **Manrope**.
- Radii: 12 px controls, 18–24 px cards, pill badges.
- Motion: 150–250 ms transitions that respect `prefers-reduced-motion`.
- Accessibility: semantic landmarks, visible focus rings, labelled controls,
  `aria-live` for counters and status, keyboard-operable dialogs and menus.

## 7. Project structure

```
freshcart/
  src/
    app/
      (auth)/          login, register, forgot-password, reset-password
      (store)/
        (protected)/   cart, wishlist, checkout, allorders, account, layout
        products/      listing + detail
        categories/    listing + detail
        brands/        listing + detail
        page.tsx       homepage
      api/             BFF route handlers
      layout.tsx       document shell, providers, footer
      globals.css      design tokens
    components/
      account/ auth/ cart/ catalog/ checkout/ home/ layout/ orders/
      providers/ shared/ ui/ wishlist/
    lib/
      addresses/ api/ auth/ cart/ catalog/ config/ forms/ logging/
      orders/ payments/ query/ validation/
    types/
  proxy.ts
  tests/
  .env.example
  API_MAP.md
  PROJECT_PLAN.md
  PROJECT_STATUS.md
  README.md
```

## 8. Implementation phases

| Phase | Status | Outcome |
| --- | --- | --- |
| 0 — Discovery and API audit | ✅ Complete | Repository inspected; live API audited; docs created |
| 1 — Foundation | ✅ Complete | Scaffold, tokens, BFF/session helpers, typed API client |
| 2 — Shared layout and homepage | ✅ Complete | Storefront shell, reusable components, real-data homepage |
| 3 — Catalog | ✅ Complete | Product/category/brand listing and detail routes, search fallback |
| 4 — Authentication | ✅ Complete | Login, registration, recovery, account and session-aware navigation |
| 5 — Cart and wishlist | ✅ Complete | Server-authoritative stock checks, live badges, pages and actions |
| 6 — Checkout and payments | ✅ Complete | Review/shipping/COD/card redirect, signed confirmation within documented limits |
| 7 — Orders and account | ✅ Complete | Order detail, profile update, password change, address book |
| 8 — Testing and finalization | ✅ Complete | Documentation, protected-page `noindex`, safe test defaults, verification |

## 9. Testing strategy

- Unit suites compile pure helpers to `tests/.tmp` and assert behaviour without
  a server.
- Synthetic HTTP suites run a production build against a mock upstream or a
  deliberately broken upstream, using disposable sessions.
- Live suites run against the real API in two modes: account-only (no cart or
  checkout mutations) and full (creates cart mutations, COD records, and Stripe
  sessions).
- The default `npm test` runs synthetic suites only. Live modes require an
  explicit command and are documented in `README.md`.
- Manual browser passes cover responsive widths, keyboard navigation, loading
  and error states, and console errors.

## 10. Risks and decisions

| Risk / decision | Resolution |
| --- | --- |
| Broken `keyword` search | Server-side search over the cached real catalogue |
| Over-permissive order APIs | Derive the user id from the JWT and enforce ownership in the BFF |
| No profile endpoint | `verifyToken` plus a display-only metadata cookie |
| `updateMe` rejects unchanged email | Omit the unchanged email in the BFF |
| No address update endpoint | Add/remove only; no fake edit UI |
| `POST /addresses` has no validation | Validate every field in the BFF |
| `DELETE /addresses/:id` reports success for non-owned ids | Check ownership before deleting |
| Cart stock not enforced upstream | Best-effort server-side stock checks |
| Checkout return URLs fixed to `/allorders` and `/cart` | Implement both routes |
| Card payment cannot be completed safely here | Verify session creation only; document completion as unverified |
| Coupons untestable | Excluded from the UI |
| API maximum `limit` is 50 | Catalogue helpers paginate |
| Multi-project repository | The app is isolated in `freshcart/` |

## 11. Environment variables

```env
# Canonical origin. Required in production.
APP_URL=http://localhost:3000

# Local-development fallback used only when APP_URL is unset.
# NEXT_PUBLIC_APP_URL=http://localhost:3000

# Server-only upstream API (never prefix with NEXT_PUBLIC_).
API_BASE_URL=https://ecommerce.routemisr.com

# Server-only HMAC key. Required for card checkout in production (>= 32 chars).
CHECKOUT_CORRELATION_SECRET=replace-with-a-random-64-character-hex-value
```

No credentials, tokens, or secrets are committed. `.env*` is ignored except for
`.env.example`.
