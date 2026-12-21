# NorthStar storefront API inventory

## Repositories and scope

- The API host and solution are `../NorthStarRebuilt/NorthStarRebuilt/Program.cs` and `../NorthStarRebuilt/NorthStarRebuilt.slnx`. Catalog, Auth, Cart and Wishlist have separate API, application and infrastructure boundaries. Catalog, Cart and Wishlist also have persistence projects.
- The admin UI is in `../NorthStar.UI`. Its authenticated write workflows and client implementation are independent of this app.
- This standalone storefront workspace started as a CLI 18 scaffold with an empty router and Express SSR entry.
- Controllers map under unversioned `/api`; `/openapi/v1.json` and Swagger UI are Development-only. The document name does not version HTTP paths. Health probes are `/health/live` and `/health/ready`.
- Contracts below were checked against controllers, request and response records, application validators, the catalog read repository, cart pricing and offer selection, auth setup, and cart/wishlist HTTP contract tests.

| Feature | Method | Endpoint | Request | Response | Authentication | Status |
| --- | --- | --- | --- | --- | --- | --- |
| Catalog and search | GET | /api/catalog/products | page, pageSize, search, brandId, categoryId, isFeatured, sort, descending | PagedResult of ProductSummaryDto | Public | Ready |
| Product details | GET | /api/catalog/products/{productId} | GUID | ProductDetailsDto with images and variants, ETag | Public | Ready |
| Product reviews | GET | /api/catalog/products/{productId}/reviews | GUID, page, pageSize | ProductReviewsDto with nested paged reviews | Public | Shown on product pages |
| Categories | GET | /api/catalog/categories | — | CategoryLookupDto[] including parentCategoryId | Public | Ready |
| Brands | GET | /api/catalog/brands | — | BrandLookupDto[] | Public | Ready |
| Register | POST | /api/auth/register | email, password | 201 AuthUser | Public | Ready, then separate login |
| Sign in | POST | /api/auth/login | email, password | AuthSession | Public | Ready |
| Refresh | POST | /api/auth/refresh | refreshToken | Rotated AuthSession | Public | Ready, in-memory refresh supported by the storefront |
| Sign out | POST | /api/auth/logout | refreshToken | 200 empty | Bearer | Ready |
| Profile | GET | /api/auth/me | — | AuthUser | Bearer | Ready |
| User lookup | GET | /api/auth/users/{userId} | Subject user ID | AuthUser | Bearer, own account or admin | Ready, /me covers the storefront |
| Change password | POST | /api/auth/change-password | currentPassword, newPassword | 200 empty | Bearer | Ready, session revoked by security-stamp change |
| Request password reset | POST | /api/auth/forgot-password | email | 200 empty or 503 | Public | Partial, built-in sender cannot deliver email |
| Complete password reset | POST | /api/auth/reset-password | email, code, newPassword | 200 empty | Public | Partial as a customer journey until email delivery is configured |
| Google sign-in | POST | /api/auth/oauth/google | code, matching Origin, X-Requested-With | AuthSession | Public | Requires configured OAuth origin, client and secrets |
| Get cart | GET | /api/cart | — | CartDto with backend total | Bearer | Ready |
| Add cart line | POST | /api/cart/items | productId, quantity, optional variantId | CartMutationResult with IDs | Bearer | Ready |
| Update cart line | PUT | /api/cart/items/{itemId} | quantity | CartMutationResult with IDs | Bearer | Ready |
| Remove cart line | DELETE | /api/cart/items/{itemId} | Cart line GUID | CartMutationResult with IDs | Bearer | Ready |
| Clear cart | DELETE | /api/cart/items | — | CartMutationResult with IDs | Bearer | Ready |
| Get wishlist | GET | /api/wishlist | page, pageSize, descending | WishlistDto with items and count | Bearer | Ready |
| Check wishlist membership | GET | /api/wishlist/items/{productId}/exists | Product GUID | WishlistItemExistsDto | Bearer | Ready |
| Add wishlist item | POST | /api/wishlist/items | productId | WishlistMutationResult with IDs | Bearer | Ready |
| Remove wishlist item | DELETE | /api/wishlist/items/{productId} | Product GUID | WishlistMutationResult with IDs | Bearer | Ready |
| Clear wishlist | DELETE | /api/wishlist/items | — | WishlistMutationResult with IDs | Bearer | Ready |
| Guest cart, guest merge, persistent browser cookie session | — | — | — | — | — | Not implemented |
| Checkout, orders, addresses, shipping, payments, sales rankings | — | — | — | — | — | Not implemented |
| Price ranges, attribute/availability filters, related products, autocomplete | — | — | — | — | — | Not implemented as dedicated capabilities |

## Contract details and integration risks

- Page is one-based, with size 1–100 and search at most 200 characters. An exact category ID matches only that category. Browse excludes inactive and deleted products. Search matches name, SKU and description, then ranks matches regardless of the sort parameter. Without search, supported sorts are CreatedAt, Name, SKU, BasePrice and AverageRating. The homepage uses AverageRating in descending order and displays products with a positive average. BasePrice sorting is independent of discounts and variant pricing.
- Product summaries omit images, stock and variants. The first image comes from bounded detail enrichment of the currently visible page. A bulk card projection in the API would avoid those extra reads. Detail returns active variants, linked image IDs and variant stock. Products with no variant records have a base offer. A product whose variants are all inactive has the same public empty variant array, but the cart rejects it. Cart responses are authoritative for this ambiguity.
- Cart pricing uses variant override, then product discount, then base price. Add without a variant automatically selects a single available offer and rejects ambiguity. Cart writes recheck current availability/stock and return IDs only, so the UI reads the updated cart after writes. The cart response includes unit price, subtotal and total. It omits variant labels and numeric stock; labels are enriched via public details where available. Total is a cart snapshot.
- Prices omit currency. Local demo data is documented in EGP in `../NorthStarRebuilt/scripts/README.md`. A deployment must confirm its currency before supplying currency metadata. JavaScript number precision cannot cover the complete backend decimal range.
- Successful responses are raw DTOs or empty 200s. Errors use ProblemDetails with an `errors` array of code/message/field and an optional trace ID. Catalog detail can return 304 for a conditional read. Credential endpoints use backend rate limits. CORS only registers the configured Google credential POST policy. A same-origin gateway must route `/api` to the backend before Angular handles other paths.
- The storefront uses Bearer JWTs and server-provided expiry times. Auth, cart and wishlist are subject-scoped. Login issues tokens separately from registration. No role management, admin catalog endpoints or OAuth provider data are exposed by the storefront.
