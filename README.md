# NorthStar Storefront

Customer-facing **Angular 22** hybrid SSR storefront for the **NorthStar** ASP.NET Core e-commerce platform. Built as a standalone frontend repository (with sibling backend API and admin UI repositories), it delivers server-rendered public catalog discovery, real-time search autocomplete, customer accounts with cookie-backed session refresh, shopping bag and wishlist management, multi-step checkout with **Stripe Checkout** and **Cash on Delivery (COD)**, order history, and WCAG 2.2 AA–targeted light/dark UI theming.

![Angular](https://img.shields.io/badge/Angular-22.3-DD0031?logo=angular&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-22.22%2B%20%7C%2024.15%2B%20%7C%2026-339933?logo=nodedotjs&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.2-06B6D4?logo=tailwindcss&logoColor=white)
![Playwright](https://img.shields.io/badge/Playwright-1.61-2EAD33?logo=playwright&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-4.1-6E9F18?logo=vitest&logoColor=white)

> **Note:** No automated CI/CD workflow or `LICENSE` file is currently present in this repository. Status badges reflect versions verified from `package.json`.

---

## Table of Contents

- [Project Overview](#project-overview)
- [Key Features](#key-features)
- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
  - [High-Level Architecture](#high-level-architecture)
  - [Rendering Strategy & Route Matrix](#rendering-strategy--route-matrix)
  - [Authentication & Session Lifecycle](#authentication--session-lifecycle)
  - [Checkout & Payment Flow](#checkout--payment-flow)
  - [Design System & Theming](#design-system--theming)
- [Repository Structure](#repository-structure)
- [Prerequisites](#prerequisites)
- [Installation and Setup](#installation-and-setup)
- [Configuration and Environment Variables](#configuration-and-environment-variables)
  - [Environment Variables](#environment-variables)
  - [Storefront Business Configuration](#storefront-business-configuration)
  - [Configuration Files](#configuration-files)
- [Running the Application](#running-the-application)
  - [Development Mode](#development-mode)
  - [Production Build](#production-build)
  - [Running the SSR Server](#running-the-ssr-server)
  - [Running with Docker](#running-with-docker)
- [Testing Strategy](#testing-strategy)
  - [Unit Testing (Vitest)](#unit-testing-vitest)
  - [End-to-End Testing (Playwright)](#end-to-end-testing-playwright)
  - [Live Integration Verification](#live-integration-verification)
- [CI/CD Pipeline](#cicd-pipeline)
- [Security](#security)
- [Development Workflow](#development-workflow)
- [Troubleshooting](#troubleshooting)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)
- [Maintainers and Acknowledgments](#maintainers-and-acknowledgments)
- [Related Documentation](#related-documentation)

---

## Project Overview

**NorthStar Storefront** (`northstar-storefront`) is the customer-facing web application for the NorthStar clothing platform. The complete platform is composed of three sibling repositories:

| Repository | Responsibility |
| --- | --- |
| `ecommerce-frontend` *(this repository)* | Customer storefront (Angular 22 hybrid SSR + Express 5 Node server) |
| `../NorthStarRebuilt` | ASP.NET Core backend API (`Catalog`, `Auth`, `Cart`, `Wishlist`, `Orders`, `Payments`) |
| `../NorthStar.UI` | Independent admin UI |

### Purpose & Problem Solved

- Separates customer-facing storefront delivery from administrative workflows and backend domain services.
- Keeps browser API traffic **same-origin** under `/api/*`, avoiding cross-origin credential complexity in both local development (Angular dev proxy) and production (Express `/api` proxy or upstream gateway).
- Balances SEO and first-byte performance on public catalog pages (SSR + HTTP transfer cache) with strict privacy and no-caching on authenticated customer routes (`RenderMode.Client`, `X-Robots-Tag: noindex, nofollow`, `Cache-Control: private, no-store`).
- Prevents double-charges, stale cart states, and open redirects through client-side idempotency keys, authoritative server re-validation before order placement, and strict redirect origin validation for Stripe Checkout.

### Intended Users

- **Shoppers:** Browse catalog, search, filter, manage saved items and shopping bag, place orders, and track order status.
- **Frontend & Full-Stack Engineers:** Develop and test Angular 22 standalone components, signals-based state, and API integrations.
- **DevOps / Platform Engineers:** Containerize, proxy, configure TLS/CSP/host allowlists, and deploy the SSR server.
- **Security Reviewers:** Audit CSP nonces, token/cookie session handling, ProblemDetails error mapping, and redirect validation.

---

## Key Features

- **Hybrid SSR Storefront:** Public routes (`/`, `/shop`, `/products/:id`) render on the server with HTTP transfer caching and dynamic SEO metadata (`<title>`, Open Graph tags, canonical URLs, JSON-LD structured data).
- **Catalog, Search & Autocomplete:** Paginated browsing with shareable URL query parameters (`search`, `categoryId`, `brandId`, `isFeatured`, `sort`, `descending`, `minPrice`, `maxPrice`, `inStockOnly`, `color`), real-time autocomplete (`/api/catalog/products/autocomplete`), and a 60-second TTL browser response cache (capped at 100 entries) with in-flight request deduplication.
- **Product Details & Reviews:** Gallery, active variant selection (size/color/stock/price override), authoritative pricing display (`priceOverride` → `discountPrice` → `basePrice`), and paginated customer reviews.
- **Customer Authentication & Account Recovery:** Registration, sign-in, profile lookup (`/api/auth/me`), password change, sign-out, and frontend flows for forgot/reset password (`/forgot-password`, `/reset-password`; email delivery requires backend sender configuration).
- **Cookie-Backed Session Refresh:** In-memory JWT access tokens paired with HttpOnly refresh cookie transport (`X-Auth-Refresh-Transport: cookie`, `X-Requested-With: XMLHttpRequest`), a `localStorage` boolean hint (`ns_session_hint`) for startup restoration, and single-flight token rotation across concurrent protected requests.
- **Shopping Bag (`CartStore`):** Authoritative server-synced bag with duplicate-write guards, epoch-based session isolation, variant size/color rendering from `CartItemDto`, and uncertain-write recovery requiring an explicit authoritative refresh before retrying mutations.
- **Saved Items (`WishlistStore`):** Paginated full-set membership sync, toggle actions with global live-region notifications, and session-scoped state resets.
- **Checkout & Dual Payment Methods:**
  - **Stripe Checkout:** Server validation before placement, `Idempotency-Key` header (reused on retry for identical payload), strict HTTPS redirect check (`checkout.stripe.com`), `/checkout/success` webhook status polling, and `/checkout/cancel` resume/cancel flows.
  - **Cash on Delivery (COD):** Order placement without external redirect, with COD-specific order timeline and guidance.
- **Order History & Details:** Paginated `/orders` listing with status filtering, `/orders/:orderId` detail view with shipping/billing addresses, tracking info, normalized numeric/string enum handling, payment resumption, and cancellation for `PendingPayment` orders.
- **Light & Dark Theme:** Three-layer CSS token architecture with `ThemeService` (`ns_theme` in `localStorage`, `[data-theme="dark"]` root attribute), dynamic `<meta name="theme-color">`, View Transitions API integration respecting `prefers-reduced-motion`, and self-hosted `DM Sans Variable` font.
- **Security-Hardened SSR Server:** Express 5 server with per-request cryptographic CSP nonces, security response headers, `x-powered-by` disabled, and immutable caching for hashed static assets.

---

## Technology Stack

Every technology below is verified from `package.json`, configuration files, and source code.

| Category | Technology | Version / Notes |
| --- | --- | --- |
| **Language** | TypeScript | `~6.0.0` (strict mode, `strictTemplates`, ES2022 target/module) |
| **Framework** | Angular | `~22.3.0` (standalone components, signals, `@angular/forms/signals`, `@angular/ssr`) |
| **Runtime** | Node.js | `^22.22.3 \|\| ^24.15.0 \|\| ^26.0.0` (verified locally on `v24.22.3`; Docker uses `node:24-slim`) |
| **SSR Server** | Express | `^5.1.0` with `AngularNodeAppEngine` (`@angular/ssr/node`) |
| **Reactive / Core Libraries** | RxJS, `tslib` | `rxjs ~7.8.0`, `tslib ^2.8.1` |
| **Styling & Typography** | Tailwind CSS, PostCSS, Fontsource | `tailwindcss ^4.2.0`, `@tailwindcss/postcss ^4.2.0`, `postcss ^8.5.0`, `@fontsource-variable/dm-sans ^5.2.0`, `@fontsource/instrument-serif ^5.2.0` *(see note below)* |
| **Build Tooling** | Angular CLI & Build | `@angular/cli ~22.3.0`, `@angular/build ~22.3.0`, `@angular/compiler-cli ~22.3.0` |
| **Unit Testing** | Vitest & jsdom | `vitest ^4.1.0`, `jsdom ^29.0.0` via `@angular/build:unit-test` |
| **E2E & Accessibility Testing** | Playwright & axe-core | `@playwright/test ^1.61.0`, `@axe-core/playwright ^4.11.0` |
| **Containerization** | Docker | Multi-stage `Dockerfile` (`node:24-slim` build & runtime) |
| **CI/CD** | None configured | No `.github/` workflows or pipeline definitions in this repo |

> **Dependency Note:** `@fontsource/instrument-serif` is listed in `package.json`, while the active stylesheet ([src/styles.css](src/styles.css)) and [docs/brand-guidelines.md](docs/brand-guidelines.md) only import and use `DM Sans Variable` (`@fontsource-variable/dm-sans/opsz.css`).

---

## System Architecture

### High-Level Architecture

The storefront uses a layered, standalone Angular 22 architecture behind an Express 5 SSR runtime. All browser requests targeting `/api/*` remain same-origin and are forwarded to the ASP.NET Core backend API.

```mermaid
flowchart LR
    Browser["Browser Client<br/>(Angular Hydration + Signals)"]
    subgraph Edge["Storefront Host (Port 4200 dev / 4000 SSR default)"]
        Proxy["Dev Proxy (proxy.conf.cjs)<br/>or Express /api Proxy (server.ts)"]
        SSR["Express 5 + AngularNodeAppEngine<br/>(CSP Nonce, Security Headers, Static Assets)"]
    end
    API["NorthStar ASP.NET Core API<br/>(NORTHSTAR_API_ORIGIN)"]
    Stripe["Stripe Checkout<br/>(https://checkout.stripe.com)"]

    Browser -->|"HTML / Assets / Client Routes"| SSR
    Browser -->|"/api/* (same-origin)"| Proxy
    SSR -->|"SSR catalog reads<br/>(HTTP Transfer Cache)"| API
    Proxy -->|"Proxied /api/*"| API
    Browser -->|"Validated HTTPS redirect"| Stripe
    Stripe -->|"Return: /checkout/success or /cancel"| Browser
```

### Core Application Layers

| Layer | Path | Responsibility |
| --- | --- | --- |
| **SSR Entry & Security** | `server.ts` | Express 5 server, security headers, per-request CSP nonce injection, `/api` proxy (when `NORTHSTAR_API_ORIGIN` is set), immutable hashed static asset caching, `AngularNodeAppEngine` request handling. |
| **Bootstrap & Routing** | `src/main.ts`, `src/main.server.ts`, `src/app/app.config*.ts`, `src/app/app.routes.ts` | Router with View Transitions (reduced-motion aware) and scroll restoration, `bearerInterceptor`, hydration with event replay, app initializer (`ThemeService.init()` + `Session.restoreIfHinted()`), server render modes, `CSP_NONCE`, and `HTTP_TRANSFER_CACHE_ORIGIN_MAP`. |
| **API Client Layer** | `src/app/core/api/` | Typed HTTP wrapper (`Api`), ProblemDetails error normalizer (`shopError`), `LoadState<T>` helper, `CatalogApi` (with TTL cache + deduplication), `CommerceApi` (cart & wishlist), `OrdersApi` (checkout, orders, enum normalizers), and `PaymentsApi`. |
| **Auth & Navigation Guards** | `src/app/core/auth/`, `src/app/core/navigation/` | `Session` (in-memory access tokens, cookie refresh transport, single-flight rotation), `bearerInterceptor` (attaches Bearer token only to `PROTECTED` requests targeting `Api.base`), `customerGuard` + `returnTarget()` allowlist validator, and `ExternalRedirectService` (strict `checkout.stripe.com` check). |
| **Config & SEO** | `src/app/core/config/` | `STOREFRONT` config constants, `API_ORIGIN` injection token, `Seo` + `StorefrontTitle` strategy (title, meta, Open Graph, canonical URL, JSON-LD with `<` escaping), and `ThemeService`. |
| **Layout Shell** | `src/app/layout/` | Persistent `Header` (navigation, search, cart badge, theme toggle) and `Footer` (configurable links). |
| **Feature Modules** | `src/app/features/` | Lazy-loaded routes: `home`, `catalog`, `product` (including reviews), `auth` (sign-in, register, forgot/reset password, account), `cart` (+ `CartStore`), `wishlist` (+ `WishlistStore`), `checkout` (summary, Stripe & COD, success/cancel return pages), and `orders` (list, detail, status badges). |
| **Shared Primitives** | `src/app/shared/` | Reusable standalone UI components: `product-card`, `product-image`, `product-rating`, `price`, `quantity`, `save-product`, `icon`, `feedback`, and `not-found`. |

### Rendering Strategy & Route Matrix

Configured in [src/app/app.routes.ts](src/app/app.routes.ts) and [src/app/app.config.server.ts](src/app/app.config.server.ts). All private routes set `X-Robots-Tag: noindex, nofollow` and `Cache-Control: private, no-store`.

| Route | Component | Render Mode | Guard | SEO / Cache |
| --- | --- | --- | --- | --- |
| `/` | `Home` | Server (SSR) | Public | Public, HTTP transfer cache |
| `/shop` | `CatalogPage` | Server (SSR) | Public | Public, HTTP transfer cache |
| `/products/:id` | `ProductPage` | Server (SSR) | Public | Public, HTTP transfer cache |
| `/sign-in`, `/register` | `AuthPage` | Client | Public | `private`, `noindex, nofollow`, `no-store` |
| `/forgot-password` | `ForgotPasswordPage` | Client | Public | `private`, `noindex, nofollow`, `no-store` |
| `/reset-password` | `ResetPasswordPage` | Client | Public | `private`, `noindex, nofollow`, `no-store` |
| `/cart` | `CartPage` | Client | Public (requires auth for API writes) | `private`, `noindex, nofollow`, `no-store` |
| `/wishlist` | `WishlistPage` | Client | Public (requires auth for API writes) | `private`, `noindex, nofollow`, `no-store` |
| `/account` | `Account` | Client | `customerGuard` | `private`, `noindex, nofollow`, `no-store` |
| `/checkout` | `CheckoutPage` | Client | `customerGuard` | `private`, `noindex, nofollow`, `no-store` |
| `/checkout/success` | `CheckoutSuccessPage` | Client | `customerGuard` | `private`, `noindex, nofollow`, `no-store` |
| `/checkout/cancel` | `CheckoutCancelPage` | Client | `customerGuard` | `private`, `noindex, nofollow`, `no-store` |
| `/orders` | `OrdersPage` | Client | `customerGuard` | `private`, `noindex, nofollow`, `no-store` |
| `/orders/:orderId` | `OrderDetailPage` | Client | `customerGuard` | `private`, `noindex, nofollow`, `no-store` |
| `/**` | `NotFound` | Server (HTTP `404`) | Public | `private` metadata |

### Authentication & Session Lifecycle

Implemented in [src/app/core/auth/session.ts](src/app/core/auth/session.ts) and [src/app/core/auth/bearer.ts](src/app/core/auth/bearer.ts):

1. **Sign-in (`POST /api/auth/login`):** Sends `X-Auth-Refresh-Transport: cookie` and `X-Requested-With: XMLHttpRequest`. Stores the returned access token and expiry timestamps in an in-memory Angular signal (never in `localStorage`). Writes only a boolean hint (`ns_session_hint = '1'`) to `localStorage`.
2. **Startup restoration:** `provideAppInitializer` calls `Session.restoreIfHinted()`. Anonymous browsers (no hint) skip calling `/api/auth/refresh`. Hinted browsers trigger a single cookie-backed refresh to rehydrate the in-memory access token.
3. **Protected requests:** `Api.get`/`Api.write` mark authenticated calls with the `PROTECTED` `HttpContextToken` and force `transferCache: false`. `bearerInterceptor` attaches `Authorization: Bearer <token>` only when both `PROTECTED` is true and the URL starts with `Api.base + '/'`.
4. **Single-flight refresh:** When an access token is within 15 seconds of expiry (while the refresh token is still valid), `Session.access()` shares one in-flight `POST /api/auth/refresh` observable via `shareReplay`. Concurrent requests await the same rotated token.
5. **Epoch isolation:** Every sign-in and session end increments an integer `epoch`. Stores (`CartStore`, `WishlistStore`) tag snapshots, errors, and pending operations with `epoch` so stale responses from a prior session are discarded.
6. **Sign-out & password change:** `signOut()` calls `POST /api/auth/logout` with cookie transport headers, then clears tokens and hint. `changePassword()` revokes the session locally after the server confirms the change.

### Checkout & Payment Flow

Implemented in [src/app/features/checkout/checkout-page.ts](src/app/features/checkout/checkout-page.ts), [src/app/core/api/orders.ts](src/app/core/api/orders.ts), and [src/app/core/api/payments.ts](src/app/core/api/payments.ts):

```mermaid
sequenceDiagram
    actor User
    participant Checkout as CheckoutPage
    participant API as Orders / Payments API
    participant Stripe as Stripe Checkout
    participant Success as CheckoutSuccessPage

    User->>Checkout: Load /checkout
    Checkout->>API: GET /api/checkout/summary
    User->>Checkout: Submit shipping, method & payment choice
    Checkout->>API: POST /api/checkout/validate
    API-->>Checkout: Authoritative CheckoutSummary
    Checkout->>API: POST /api/checkout/place-order (Idempotency-Key)
    alt paymentMethod = "cashOnDelivery"
        API-->>Checkout: OrderDetails (COD)
        Checkout->>User: Navigate to /orders/:orderId
    else paymentMethod = "stripe"
        API-->>Checkout: OrderDetails + checkoutUrl
        Checkout->>Checkout: Validate https://checkout.stripe.com
        Checkout->>Stripe: External redirect (browser only)
        Stripe-->>Success: Return /checkout/success?session_id=...
        Success->>API: Poll GET /api/payments/sessions/:sessionId
    end
```

- **Idempotency:** A `crypto.randomUUID()` `Idempotency-Key` is generated per unique validated payload signature and reused on retries (e.g., after a `503`), then cleared on success or on `orders.price_changed`, `orders.insufficient_stock`, `orders.product_unavailable`, or `orders.idempotency_key_mismatch`.
- **Redirect Safety:** `isTrustedStripeCheckoutUrl()` verifies `https:` protocol, exact hostname `checkout.stripe.com`, no embedded credentials, default/443 port, and non-empty path before redirecting. In SSR, redirects are safe no-ops.

### Design System & Theming

Styles are organized under `src/styles/`:
- `tokens.css` — Three-layer token architecture (Primitive → Semantic → Component) with Tailwind CSS v4 `@theme` integration and `[data-theme="dark"]` parity.
- `base.css` — Reset, focus styles, reduced-motion handling, and typography defaults.
- `primitives.css` — Shared button, card, form, layout, and feedback primitives.

Full palette, typography, spacing, and motion specs are documented in [docs/brand-guidelines.md](docs/brand-guidelines.md).

---

## Repository Structure

```text
ecommerce-frontend/
├── docs/                          # Architecture, API inventory, brand & verification docs
│   ├── api-inventory.md           # Backend endpoint contract mapping & integration notes
│   ├── architecture.md            # Storefront architecture & initial delivery plan
│   ├── brand-guidelines.md        # Visual identity, WCAG-verified color & type tokens
│   ├── live-verification.md       # LocalDB + ASP.NET Core live E2E test setup
│   └── verification.md            # Implementation checks & DB adoption notes
├── e2e/                           # Playwright end-to-end tests & isolated fixture server
│   ├── fixtures-api.mjs           # Mocked contract-shaped API server (port 4311)
│   ├── proxy.conf.json            # Dev proxy targeting fixtures-api.mjs
│   ├── storefront.spec.ts         # Core catalog, auth, cart, wishlist & a11y specs
│   ├── stripe-checkout.spec.ts    # Stripe redirect, success polling & cancel/resume specs
│   └── live-storefront.spec.ts    # Opt-in live ASP.NET Core + SQL Server journey
├── public/                        # Static assets served at site root
│   ├── images/                    # Responsive homepage campaign imagery (640w, 1280w)
│   ├── favicon.ico
│   ├── northstar.svg              # Polaris brand mark
│   └── robots.txt                 # Disallows /api/
├── src/
│   ├── index.html                 # HTML shell (meta theme-color, favicon)
│   ├── main.ts                    # Browser bootstrap
│   ├── main.server.ts             # SSR bootstrap
│   ├── styles.css                 # Tailwind v4 + Fontsource + layered design tokens
│   ├── styles/                    # tokens.css, base.css, primitives.css
│   └── app/
│       ├── app.component.ts       # Root shell (skip link, header, main, footer, notices)
│       ├── app.config.ts          # Browser providers (router, HTTP, hydration, theme, session)
│       ├── app.config.server.ts   # SSR routes, headers, CSP_NONCE, transfer cache origin map
│       ├── app.routes.ts          # Lazy-loaded route definitions
│       ├── core/
│       │   ├── api/               # Api, shopError, LoadState, Catalog/Commerce/Orders/Payments APIs
│       │   ├── auth/              # Session, bearerInterceptor, customerGuard, returnTarget
│       │   ├── config/            # STOREFRONT, API_ORIGIN, Seo, StorefrontTitle, ThemeService
│       │   └── navigation/        # ExternalRedirectService (Stripe URL validation)
│       ├── features/
│       │   ├── auth/              # AuthPage, Account, ForgotPasswordPage, ResetPasswordPage
│       │   ├── cart/              # CartPage, CartStore
│       │   ├── catalog/           # CatalogPage, catalog-query URL parser
│       │   ├── checkout/          # CheckoutPage, summary panel, success/cancel return pages
│       │   ├── home/              # Home campaign & curated product listings
│       │   ├── orders/            # OrdersPage, OrderDetailPage, order-status-badge
│       │   ├── product/           # ProductPage, ProductReviews
│       │   └── wishlist/          # WishlistPage, WishlistStore
│       ├── layout/                # Header, Footer
│       └── shared/                # Reusable UI primitives & NotFound
├── .dockerignore                  # Excludes node_modules, dist, .angular, .git, tmp, reports
├── .editorconfig                  # 2-space indent, single quotes for .ts, LF/UTF-8
├── .postcssrc.json                # Enables @tailwindcss/postcss
├── angular.json                   # Angular 22 build/serve/test config & bundle budgets
├── Dockerfile                     # Multi-stage node:24-slim SSR container image
├── package.json                   # Dependencies, engines & npm scripts
├── package-lock.json              # Locked dependency tree
├── playwright.config.ts           # Default Playwright config (fixture API + 3 viewports)
├── playwright.live.config.ts      # Live Playwright config (real API on port 4312)
├── proxy.conf.cjs                 # Dev proxy using NORTHSTAR_API_ORIGIN (default 127.0.0.1:5212)
├── proxy.conf.json                # Static fallback dev proxy config (127.0.0.1:5212)
├── server.ts                      # Express 5 SSR server, CSP nonces & /api reverse proxy
├── tsconfig.json                  # Strict TypeScript 6 base config
├── tsconfig.app.json              # App & SSR build tsconfig
└── tsconfig.spec.json             # Vitest unit test tsconfig
```

> Local workspace directories such as `.vscode/`, `.agents/`, `tmp/`, `dist/`, `.angular/`, and `test-results/` are either editor/tooling helpers or generated output and are omitted from the architectural tree above.

---

## Prerequisites

- **Node.js:** `^22.22.3 || ^24.15.0 || ^26.0.0` (verified on `v24.22.3`).
- **npm:** Compatible with Node.js (verified with `11.2.0`).
- **NorthStar ASP.NET Core API** *(for live local browsing and live E2E tests):* Available in the sibling `../NorthStarRebuilt` repository with .NET SDK and SQL Server / LocalDB configured per its documentation.
- **Chromium (Playwright):** Installed via `npx playwright install chromium`, or supplied via `NORTHSTAR_CHROMIUM_PATH`.
- **Docker** *(optional):* Required only for building/running the containerized SSR image.

---

## Installation and Setup

```powershell
# 1. Clone the repository (replace URL with your actual remote)
git clone <repository-url>
cd ecommerce-frontend

# 2. Install exact locked dependencies
npm ci

# 3. (Optional) Install Playwright Chromium for E2E tests
npx playwright install chromium
```

For full-stack local development, start the sibling backend API first (from the parent workspace containing both `NorthStarRebuilt` and `ecommerce-frontend`):

```powershell
dotnet run --project ./NorthStarRebuilt/NorthStarRebuilt --launch-profile http
```

The backend's local SQL Server setup, migrations, and catalog seed are documented in the sibling `../NorthStarRebuilt` repository.

---

## Configuration and Environment Variables

No `.env` or `.env.example` file is used by this repository; runtime settings are read directly from process environment variables.

### Environment Variables

| Variable | Used In | Default | Purpose |
| --- | --- | --- | --- |
| `NORTHSTAR_API_ORIGIN` | `proxy.conf.cjs`, `server.ts`, `app.config.server.ts`, `playwright.live.config.ts`, `e2e/live-storefront.spec.ts` | `http://127.0.0.1:5212` *(dev proxy & SSR)*; unset disables Express `/api` proxy (`404`); `http://127.0.0.1:8080` *(live E2E)* | Upstream origin of the ASP.NET Core API. |
| `PORT` | `server.ts`, `Dockerfile` | `4000` (`server.ts`) / `4200` (`Dockerfile`) | TCP port for the Node SSR server. |
| `HOST` | `server.ts`, `Dockerfile` | `0.0.0.0` | Network interface bound by the Node SSR server. |
| `NG_ALLOWED_HOSTS` | Angular SSR runtime *(documented in prior README)* | `localhost`, `127.0.0.1` (`angular.json`) | Recognized storefront hostnames for SSR host validation in production. |
| `NORTHSTAR_CHROMIUM_PATH` | `playwright.config.ts`, `playwright.live.config.ts` | Playwright-managed Chromium | Optional path to a preinstalled Chromium executable. |
| `NORTHSTAR_SMOKE_PRODUCT_ID` | `e2e/live-storefront.spec.ts` | *(required for live suite)* | GUID of the seeded test product exercised by the live Playwright suite. |

> **Port Default Note:** `proxy.conf.cjs`, `proxy.conf.json`, and `src/app/app.config.server.ts` default `NORTHSTAR_API_ORIGIN` to `http://127.0.0.1:5212`, while `playwright.live.config.ts` and `e2e/live-storefront.spec.ts` default to `http://127.0.0.1:8080`. Always set `NORTHSTAR_API_ORIGIN` explicitly when running the live E2E suite against port `5212`.

### Storefront Business Configuration

Before building for production, review and update [src/app/core/config/storefront.ts](src/app/core/config/storefront.ts):

```ts
export const STOREFRONT = {
  name: 'NorthStar',
  currency: 'EGP' as string | null, // Set confirmed deployment currency or null for decimal-only prices
  locale: 'en-EG',
  siteOrigin: '' as string,         // Set canonical HTTPS origin (e.g., https://shop.example.com)
  support: [] as readonly { label: string; url: string }[],
  policies: [] as readonly { label: string; url: string }[],
  social: [] as readonly { label: string; url: string }[],
};
```

- Setting `siteOrigin` enables `<link rel="canonical">` and `og:url` metadata in [src/app/core/config/seo.ts](src/app/core/config/seo.ts).
- When deploying publicly, generate a sitemap from active category and product IDs (including `/` and `/shop`, omitting search permutations and private customer routes) and advertise it from `public/robots.txt`.

### Configuration Files

| File | Purpose |
| --- | --- |
| `angular.json` | Build targets (`outputMode: "server"`), SSR entry (`server.ts`), security `allowedHosts`, proxy config, and production bundle budgets (initial: `375kB` warn / `500kB` error; component style: `6kB` warn / `10kB` error). |
| `proxy.conf.cjs` | Dynamic development proxy forwarding `/api/**` to `NORTHSTAR_API_ORIGIN` (default `http://127.0.0.1:5212`). |
| `proxy.conf.json` | Static JSON equivalent of the dev proxy targeting `http://127.0.0.1:5212`. |
| `tsconfig.json` / `tsconfig.app.json` / `tsconfig.spec.json` | Strict TypeScript 6 compiler options for the app, SSR entry, and Vitest specs. |
| `.postcssrc.json` | Registers `@tailwindcss/postcss` for Tailwind CSS v4. |
| `.editorconfig` | Repository formatting rules (2 spaces, UTF-8, single quotes in `.ts`). |

---

## Running the Application

All npm scripts invoke local CLI binaries under `./node_modules/`.

### Development Mode

```powershell
# Uses proxy.conf.cjs -> http://127.0.0.1:5212 by default
npm start

# Override the backend API origin
$env:NORTHSTAR_API_ORIGIN = 'http://127.0.0.1:5212'
npm start
```

Open `http://localhost:4200`. Browser requests under `/api/*` are proxied to the configured API origin.

### Production Build

```powershell
npm run build
```

Builds both browser and server bundles into `dist/ecommerce-frontend/` with output hashing enabled and enforces the budgets in `angular.json`.

### Running the SSR Server

```powershell
$env:PORT = '4000'
$env:NORTHSTAR_API_ORIGIN = 'http://127.0.0.1:5212'
npm run serve:ssr
```

Expected output:

```text
NorthStar SSR listening on http://0.0.0.0:4000
```

In production behind a reverse proxy or API gateway:
- Route `/api/*` directly to ASP.NET Core (or set `NORTHSTAR_API_ORIGIN` so Express proxies it).
- Terminate TLS at the gateway, configure `NG_ALLOWED_HOSTS` for recognized storefront hostnames, and strip client-supplied forwarded headers at the edge.

### Running with Docker

The multi-stage [Dockerfile](Dockerfile) builds the app in `node:24-slim` and copies only production dependencies and `dist/ecommerce-frontend` into the runtime image:

```powershell
docker build -t northstar-storefront .
docker run --rm -p 4200:4200 `
  -e NORTHSTAR_API_ORIGIN="https://api.example.com" `
  northstar-storefront
```

The container defaults to `NODE_ENV=production`, `HOST=0.0.0.0`, and `PORT=4200`.

---

## Testing Strategy

### Unit Testing (Vitest)

```powershell
npm test
```

Runs `ng test --watch=false` using `@angular/build:unit-test`, Vitest 4, and jsdom. There are **7 spec files (42 test cases)** colocated with source code:

| Spec File | Focus |
| --- | --- |
| `src/app/core/api/contracts.spec.ts` | Query/filter parsing (incl. Arabic search), single-flight token rotation, session restoration hints, open-redirect rejection, cart sync/uncertain writes, wishlist pagination, catalog cache/deduplication, autocomplete, and `shopError` mapping (incl. 429 & stock errors). |
| `src/app/core/api/payments.spec.ts` | `PaymentsApi` requests, numeric/string status normalization, ProblemDetails mapping, `returnTarget` validation, and `isTrustedStripeCheckoutUrl` / SSR no-op behavior. |
| `src/app/features/checkout/cod-checkout.spec.ts` | COD payment method normalization, timeline rendering, checkout submission without Stripe redirect, and order/orders-list COD UI states. |
| `src/app/features/checkout/stripe-checkout.spec.ts` | Trusted/untrusted Stripe redirects, `/checkout/success` polling (`Pending` → `Succeeded`, `Processing`, `Failed`, `Expired`, timeout/retry, destroy cleanup, 401 handling), and `/checkout/cancel` resume/cancel flows. |
| `src/app/features/home/home.spec.ts` | Homepage rendering from listing requests with zero per-card detail fan-out, navigation, and error/retry states. |
| `src/app/features/orders/orders.spec.ts` | Enum normalization, lifecycle timelines, 503 error mapping, `Idempotency-Key` reuse on retry, order details, cancellation, and `Complete payment`. |
| `src/app/shared/ui.spec.ts` | Product card rendering, discounts, image fallback, direct `mainImageUrl`, and quantity stepper validation. |

> **Coverage Reporting:** No code coverage provider or threshold is currently configured in `angular.json` or `package.json`.

### End-to-End Testing (Playwright)

```powershell
npm run test:e2e
```

Configured by [playwright.config.ts](playwright.config.ts):
- Starts an isolated fixture API server (`node e2e/fixtures-api.mjs` on `http://127.0.0.1:4311`) and Angular dev server (`http://127.0.0.1:4310` with `e2e/proxy.conf.json`).
- Runs `workers: 1` with `trace: 'retain-on-failure'` across **3 viewport projects**: `desktop` (`1440×1000`), `tablet` (`768×1024`, touch), and `mobile` (`320×800`, touch/mobile).
- Suites included:
  - `e2e/storefront.spec.ts` — SSR catalog rendering, axe accessibility checks, responsive browsing, registration/sign-in, wishlist & bag updates, HTTP 404s, unavailable/empty search states, ranked products, and reviews.
  - `e2e/stripe-checkout.spec.ts` — Order placement, Stripe redirect, `/checkout/success` webhook polling, `/checkout/cancel` resume payment, and cancelling unpaid orders.

### Live Integration Verification

```powershell
$env:NORTHSTAR_API_ORIGIN = 'http://127.0.0.1:5212'
$env:NORTHSTAR_SMOKE_PRODUCT_ID = '<productId>'
npm run test:e2e:live
```

Configured by [playwright.live.config.ts](playwright.live.config.ts). Exercises `e2e/live-storefront.spec.ts` on `http://127.0.0.1:4312` against a real ASP.NET Core API and dedicated SQL Server test database. See [docs/live-verification.md](docs/live-verification.md) for full database and test-product preparation steps.

---

## CI/CD Pipeline

**Status: Not configured.**

This repository does not contain any CI/CD workflow definitions (no `.github/workflows/`, GitLab CI, Azure Pipelines, or similar files). All builds, unit tests, E2E checks, and Docker image builds are currently executed locally.

Recommended baseline pipeline stages when CI is added (matching existing scripts):
1. `npm ci`
2. `npm run build` (includes strict TypeScript/template compilation and bundle budget enforcement)
3. `npm test` (Vitest unit tests)
4. `npx playwright install chromium && npm run test:e2e` (isolated E2E + axe checks)
5. `docker build -t northstar-storefront .` (container image verification)

---

## Security

Only verified controls implemented in this repository are listed below:

- **HTTP Security Headers (`server.ts`):**
  - Disables `X-Powered-By`.
  - Sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`.
  - Emits `Content-Security-Policy-Report-Only` with a per-request 16-byte cryptographic `nonce` (`script-src 'self' 'nonce-<nonce>'`, `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'`, `font-src 'self'`, `connect-src 'self'`, `form-action 'self'`, `img-src 'self' data: https://raw.githubusercontent.com https://cdn.dummyjson.com`).
  - *Note:* CSP is currently in **Report-Only** mode, not enforcing mode.
- **Token & Session Handling (`src/app/core/auth/`):**
  - Access tokens are stored strictly in memory (`Session` signal), never in `localStorage` or `sessionStorage`. Only a boolean flag (`ns_session_hint`) is persisted to avoid unnecessary refresh requests for anonymous visitors.
  - Refresh tokens use HttpOnly cookie transport (`X-Auth-Refresh-Transport: cookie`, `X-Requested-With: XMLHttpRequest`).
  - `bearerInterceptor` attaches `Authorization: Bearer` headers exclusively to requests marked with `PROTECTED` targeting `Api.base + '/'`.
  - Protected HTTP calls disable Angular HTTP transfer caching (`transferCache: false`).
- **Private Route Protection (`src/app/app.config.server.ts`):**
  - Authenticated and transactional routes send `X-Robots-Tag: noindex, nofollow` and `Cache-Control: private, no-store`.
- **Redirect & Input Safety:**
  - `returnTarget()` strictly allowlists internal post-login redirect paths and blocks backslashes and control characters (`[\u0000-\u001f]`).
  - `isTrustedStripeCheckoutUrl()` permits external payment redirects only to `https://checkout.stripe.com` without embedded credentials.
  - JSON-LD structured data in `Seo.set()` escapes `<` characters as `\u003c`.
- **Safe Error Mapping (`src/app/core/api/http.ts`):**
  - `shopError()` maps server ProblemDetails responses to curated user-facing messages and only surfaces messages for an explicit allowlist of actionable domain error codes, preventing raw server internals from leaking to the UI.
- **Vulnerability Disclosure:** No `SECURITY.md` file exists in this repository. Security issues should be reported privately to the repository maintainers once a disclosure contact is established.
- **Not Configured:** Automated dependency scanning (e.g., Dependabot, Snyk, CodeQL), SAST, and enforcing-mode CSP are not configured in this repository.

---

## Development Workflow

- **Branching & Commits:** The repository currently has a single `master` branch with no enforced commit linter, branching policy, or PR template documented.
- **Code Style:** Follows [.editorconfig](.editorconfig) (2-space indentation, UTF-8, single quotes for `.ts` files, trailing whitespace trimmed except in `.md`).
- **TypeScript & Angular Conventions:**
  - Strict TypeScript (`strict`, `noImplicitOverride`, `noPropertyAccessFromIndexSignature`, `noImplicitReturns`, `noFallthroughCasesInSwitch`) and `strictTemplates`.
  - Standalone components with `ChangeDetectionStrategy.OnPush` and Angular signals.
  - Editor setup: [.vscode/extensions.json](.vscode/extensions.json) recommends `angular.ng-template`.
- **Local Verification Before Opening a PR:**
  ```powershell
  npm run build
  npm test
  npm run test:e2e
  ```

---

## Troubleshooting

| Symptom | Cause | Resolution |
| --- | --- | --- |
| `/api/*` returns `502 API unavailable` in SSR mode | `NORTHSTAR_API_ORIGIN` is unreachable or the backend is not running. | Start the sibling `NorthStarRebuilt` API and verify `GET /health/ready` returns `200`, then confirm `NORTHSTAR_API_ORIGIN` matches its URL. |
| `/api/*` returns `404` in SSR mode | `NORTHSTAR_API_ORIGIN` is unset when running `npm run serve:ssr` (the Express `/api` proxy returns `404` when empty). | Set `$env:NORTHSTAR_API_ORIGIN` before starting the SSR server, or route `/api/*` to ASP.NET Core at your reverse gateway. |
| Live E2E fails to reach the API | `playwright.live.config.ts` defaults `NORTHSTAR_API_ORIGIN` to `http://127.0.0.1:8080`, whereas local dev API commonly runs on port `5212`. | Explicitly set `$env:NORTHSTAR_API_ORIGIN = 'http://127.0.0.1:5212'` and `$env:NORTHSTAR_SMOKE_PRODUCT_ID = '<guid>'` before running `npm run test:e2e:live`. |
| Playwright cannot launch browser | Chromium is not installed or is in a custom location. | Run `npx playwright install chromium`, or set `NORTHSTAR_CHROMIUM_PATH` to an existing Chromium binary. |
| Sign-in state does not survive reload | Refresh cookie was not set/sent (e.g., cross-origin API without proxy) or `ns_session_hint` storage is blocked. | Always access the API through the same-origin `/api` proxy so HttpOnly cookies apply to the storefront origin. |
| Stripe redirect blocked on checkout | Backend returned a `checkoutUrl` that is not `https://checkout.stripe.com/...`. | Verify backend Stripe configuration returns an official HTTPS Checkout URL. |
| `npm run build` fails bundle budget | Initial bundle exceeded `500kB` or a component stylesheet exceeded `10kB` (`angular.json`). | Inspect added dependencies/styles and lazy-load non-shell feature code. |
| Forgot/reset password sends no email | Built-in backend sender cannot deliver email without provider configuration (per [docs/api-inventory.md](docs/api-inventory.md)). | Configure a real email sender in the sibling `NorthStarRebuilt` API repository. |

---

## Roadmap

No formal roadmap document exists in this repository. Based on [docs/api-inventory.md](docs/api-inventory.md) and [docs/verification.md](docs/verification.md), the following items remain pending configuration or external integration:

- Backend email sender integration for customer password recovery (`/forgot-password` / `/reset-password`).
- Explicit OAuth client/origin/secret configuration for Google sign-in (`POST /api/auth/oauth/google`).
- Production business configuration in [src/app/core/config/storefront.ts](src/app/core/config/storefront.ts) (confirmed currency, canonical HTTPS `siteOrigin`, support/policy/social URLs) and sitemap generation.
- Transitioning `Content-Security-Policy-Report-Only` in [server.ts](server.ts) to an enforcing `Content-Security-Policy` header after production telemetry validation.
- Automated CI/CD workflows, security scanning, and unit test coverage reporting.
- Updating [docs/api-inventory.md](docs/api-inventory.md) and [docs/architecture.md](docs/architecture.md) to reflect the now-implemented checkout, orders, payments, autocomplete, and cookie-backed refresh flows.

---

## Contributing

No dedicated `CONTRIBUTING.md` exists in this repository. Until formal contribution guidelines are added:

1. Create a feature branch from `master`.
2. Keep changes focused and follow existing Angular standalone/signal patterns and `.editorconfig` rules.
3. Add or update colocated Vitest specs (`*.spec.ts`) and Playwright tests (`e2e/*.spec.ts`) for behavioral changes.
4. Run `npm run build`, `npm test`, and `npm run test:e2e` before requesting review.
5. Never commit credentials, tokens, or local environment secrets.

---

## License

**No license file (`LICENSE` / `LICENSE.md`) is present in this repository.** `package.json` declares `"private": true`. All rights should be treated as reserved until an explicit license is added by the repository owners.

---

## Maintainers and Acknowledgments

No `MAINTAINERS`, `CODEOWNERS`, or author fields are defined in this repository or in `package.json`. Contact information should be added when repository governance is formalized.

---

## Related Documentation

- [API Integration Inventory](docs/api-inventory.md) — Backend endpoint contracts, auth requirements, and contract nuances *(note: predates the frontend checkout/orders/payments/autocomplete implementations)*.
- [Storefront Architecture & Delivery Plan](docs/architecture.md) — Initial design tokens, module responsibilities, and delivery sequencing.
- [Brand Guidelines](docs/brand-guidelines.md) — Visual identity, WCAG 2.2 AA/AAA contrast-verified light & dark palettes, typography, spacing, and motion standards.
- [Live Verification Setup](docs/live-verification.md) — Preparing a dedicated SQL Server LocalDB database and running `npm run test:e2e:live`.
- [Verification & Release Status](docs/verification.md) — Historical build/test verification checks, local database adoption log, and campaign asset prompt.
