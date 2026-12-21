# Implementation and verification

| Phase | Delivered files | Contracts exercised |
| --- | --- | --- |
| Discovery | `docs/api-inventory.md` | Read controller, DTO, repository, validator and test implementations. Compared route groups with the running Development OpenAPI document. |
| Architecture and design | `docs/architecture.md`, `angular.json`, `src/styles.css`, `src/app/layout`, `public/images` | Established Angular 22 hybrid rendering, storefront tokens, responsive navigation, keyboard focus and campaign imagery. |
| Public storefront | `src/app/core/api/catalog.ts`, `src/app/features/home`, `catalog`, `product`, `src/app/shared` | `GET /api/catalog/products` for browse, featured and search. `GET /api/catalog/products/{id}`, `GET /api/catalog/categories` and `GET /api/catalog/brands`. |
| Customer features | `src/app/core/auth`, `src/app/core/api/commerce.ts`, `src/app/features/auth`, `cart` and `wishlist` | Register, login, profile, refresh, logout and password change. Cart read, add, update and remove. Wishlist read, add and remove. |
| Hardening | `server.ts`, `src/app/core/config/seo.ts`, `e2e`, colocated unit specs | Route status codes, protected response headers, public SSR, accessible browsing, session rotation, checkout boundary and recovery from uncertain cart writes. |

## Checks

- Angular 22.3.0 production build and strict Angular template compilation passed on Node 24.22.3. Initial browser assets are approximately 358 kB raw and 97 kB estimated compressed. The build enforces an initial warning budget of 375 kB and a maximum of 500 kB.
- Nine Vitest tests passed. They cover API request shapes, filter parsing, token rotation, redirect validation, cart synchronization, uncertain writes, wishlist pagination, safe errors and focused UI components.
- Nine Chromium Playwright cases passed across 1440 px desktop, 768 px tablet and 320 px mobile. The suite covers product browsing and search, category filters, variant selection, registration, sign-in, cart, wishlist, profile, logout, empty and unavailable search states, HTTP 404s and noindex on the account response. Protected writes use an isolated test server.
- Axe reported zero violations on the tested homepage viewports and the desktop product page. Keyboard checks cover skip navigation and opening and closing the mobile menu. The static accessibility scanner also inspected route templates. Its landmark and conditional-heading findings reflect scanning fragments apart from the composed shell. Text contrast checks measured 13.41:1 for ink on canvas and 9.78:1 for canvas on forest.
- Initial live API reads returned 99 active products, 10 categories, 19 matches for “jacket,” and two images and six variants for the sampled rain jacket. Anonymous cart and wishlist requests returned 401. Before adoption, the readiness endpoint returned 503 because the catalog migration history table was missing.
- The production SSR build rendered the live homepage through a local same-origin gateway and passed browser navigation from search to a real product. Desktop and 320 px homepage captures were reviewed. One unthrottled local desktop run measured 133 ms to first byte, 344 ms LCP and 0.027 CLS.
- A separate LocalDB catalog passed readiness with Catalog, Cart, Wishlist and Identity migrations applied and customer roles provisioned. The live Playwright journey verified registration, sign-in, JWT refresh, wishlist add and remove, cart add, quantity update and removal, authoritative totals, a stock conflict, password change, and sign-out against ASP.NET Core and SQL Server. [Repeat the live checks](live-verification.md)

## Local development database adoption

- Compared the seven `NorthStarClothingDev` catalog tables against a database built from the initial migration. All 107 schema entries matched, including columns, indexes, checks and foreign keys. The backup passed SQL Server checksum verification and was restored to a separate LocalDB database. [Backend adoption procedure](../../NorthStarRebuilt/NorthStar.Infrastructure.Catalog/README.md#adopting-an-existing-database)
- Applied the generated EF migration history entry for `20261116112719_InitialCatalog` on the restored copy and verified HTTP readiness. Rechecked the original against the baseline and backup before recording the same history entry in `NorthStarClothingDev`.
- Applied the existing Auth, Cart and Wishlist migrations and provisioned the built-in `Admin` and `Customer` roles. Post-provisioning SHA-256 data fingerprints matched the backup for all seven catalog tables. The database retained 100 product rows, 99 of which are publicly listed.
- The standard HTTP launch profile returned 200 for `/health/live` and `/health/ready`. Public listing, search, category and detail calls succeeded. Anonymous access to the profile, cart and wishlist returned 401.
- The storefront SSR browser smoke test passed against the adopted development database. It rendered the homepage, searched for a jacket, opened the product page and checked the 320 px mobile layout for horizontal overflow.
- The verified backup is at `%LOCALAPPDATA%/NorthStar/CatalogAdoption/20261122142250/NorthStarClothingDev.bak`. The restored database is `NorthStarCatalogAdoptionReview_20261122142250`.

## Release dependencies

- Checkout, order placement and history, addresses, shipping, payments and guest carts need backend contracts. The shopping bag surfaces the checkout availability boundary.
- Password recovery depends on a working reset email sender. Google sign-in requires provider configuration. Persistent browser authentication would require a server-side session design.
- Confirm deployment currency, canonical origin, support and policy URLs, and HTTPS gateway settings. End-user Core Web Vitals and manual screen-reader testing remain release checks.

## Campaign asset

The built-in image generation tool produced the homepage campaign photograph. The delivered responsive files are `public/images/everyday-edit-640.jpg` and `public/images/everyday-edit-1280.jpg`. Catalog product media comes from the API.

> Photorealistic fashion editorial campaign photo for a premium contemporary everyday apparel storefront. A single young adult woman with dark hair pulled back in a low tie, wearing a beautiful warm ivory cotton trench jacket with large lapels and a dark olive inner layer, with tailored dark olive trousers. Relaxed pose looking off camera, one hand at the collar, walking through clean warm sand-colored monolithic sandstone architectural walls, diagonal shadows from late afternoon light. Editorial fashion photography, natural texture and imperfections, warm cream and olive palette. Medium-wide view from head down to upper thighs, subject roughly centered horizontally with breathing room above head and to each side, sized to fill a right-half website hero. Landscape 3:2. No text, logos, visible labels, typography, frames or watermarks. This is a campaign image, not a catalog SKU.
