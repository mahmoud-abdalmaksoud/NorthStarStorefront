# Storefront architecture and delivery plan

## Discovery and design

The app lives in the existing `ecommerce-frontend` repository. The API inventory maps the customer-facing contract and its limits. Use Angular 22 with a compatible Node 24 release and TypeScript 6. Keep the SPA shell and checkout-independent feature areas in the storefront. Route browser API traffic through the same origin.

Design direction is an editorial apparel shop under the NorthStar name. The campaign image occupies the right half of the homepage at desktop widths, while the headline and collection CTA align to the catalog grid. Catalog pages put products and filter controls in the first viewport. Product details place selection and purchase controls beside the main image, moving underneath the gallery on mobile. An initially generic grid of promotional cards was replaced by one campaign image and API-driven product and category lists.

| Token | Value or role |
| --- | --- |
| Canvas, surface, ink | #f8f7f2, #ffffff, #232c26 |
| Forest, muted text, rule | #21463a, #536057, #d8ddd4 |
| Success and error | #285c3c and #9d302d |
| Type | Instrument Serif for display, DM Sans for text and controls |
| Layout | 80rem maximum container, 1–2rem gutters, 4px spacing increments |
| Responsive | 36rem, 54rem and 72rem transitions for grids and navigation |
| Shape and motion | 4px controls, flat surfaces, focus outline, brief hover feedback, reduced-motion override |
| Feedback | Reserved image proportions, labeled skeletons, actionable errors, neutral empty states |

## Responsibilities

- `core/api` holds DTOs, filtered HTTP clients and ProblemDetails mapping. Presentation uses signals and cancellable observable reads. Shared signals provide session, cart badge and wishlist membership.
- `layout` renders search, category navigation, cart state, and configurable footer content. Components share type, spacing, button, price, and feedback primitives.
- `features` owns home, catalog/search, product details, cart, wishlist, authentication and account. Public routes are lazy-loaded except the minimal shell. URL query params carry catalog filters.
- Storefront tokens are tab-memory only. Single-flight refresh uses actual expiry times, and auth is restricted to the configured API. Reload requires sign-in. A secure persistent login would require a server-owned session/BFF decision and CSRF design.
- Home, shop and product pages render on the server and transfer public catalog responses for hydration. Private flows are client-rendered and carry noindex headers. Deployment supplies a canonical origin and confirms currency.

## Delivery order

1. Verify the public and protected contracts, validate the local API where available and record missing features.
2. Establish the shell, design tokens, URL state, data access, rendering configuration and public catalogs. Verify a real product route before adding customer writes.
3. Add account, cart and wishlist using backend rules and explicit sign-in. Guard against duplicate operations and refresh authoritative state after mutations.
4. Verify build budgets, desktop/tablet/mobile journeys, accessibility, SSR metadata and safe error states. Use contract-shaped fixtures for isolated automated mutations.
5. Revisit checkout, order history and shipping only after contracts exist. Enable password recovery and social sign-in when the corresponding service configuration is supplied. Confirm business currency, public site origin, policies and support details for release.
