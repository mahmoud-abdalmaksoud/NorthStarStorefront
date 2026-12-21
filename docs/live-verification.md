# Live customer verification

The live Playwright suite runs the actual storefront, ASP.NET Core API, and SQL Server. It creates a test customer, changes that customer's password, and exercises cart and wishlist writes. Use a dedicated local test database. The suite targets the loopback API on port 5212 and checks that it is ready and contains the designated fixture product before registering a customer.

## Prepare the API

In a dedicated PowerShell terminal, start the local SQL Server instance and point all backend modules at a fresh database. Run the commands from the `NorthStarRebuilt` repository root.

```powershell
sqllocaldb start TestDB
$smokeDatabase = 'NorthStarStorefrontSmoke_' + [Guid]::NewGuid().ToString('N')
$env:ConnectionStrings__Catalog = 'Server=(localdb)\TestDB;Database=' + $smokeDatabase + ';Integrated Security=True;TrustServerCertificate=True'

dotnet tool restore
dotnet run --project NorthStarRebuilt --launch-profile http -- --initialize-catalog
dotnet run --project NorthStarRebuilt --launch-profile http -- --initialize-cart
dotnet run --project NorthStarRebuilt --launch-profile http -- --initialize-wishlist
dotnet tool run dotnet-ef database update --project NorthStar.Infrastructure.Auth --startup-project NorthStar.Infrastructure.Auth --context AuthDbContext
dotnet run --project NorthStarRebuilt --launch-profile http -- --provision-auth-roles
```

Use the backend's local [JWT and administrator setup](../../NorthStarRebuilt/NorthStar.Infrastructure.Auth/README.md) to provision a test administrator in the same terminal and database. Start the API with `dotnet run --project NorthStarRebuilt --launch-profile http`. Check that `GET /health/ready` returns 200.

## Add the test product

In Swagger, sign in as the test administrator and authorize the catalog requests with its access token. Use the `productId` from the create response. For each subsequent mutation, send the latest response's `version` as a quoted value in `If-Match`.

| Method and route | Request body |
| --- | --- |
| `POST /api/catalog/admin/products` | `{"name":"Storefront Verification Jacket","sku":"STORE-SMOKE","basePrice":150,"discountPrice":125,"isFeatured":true}` |
| `POST /api/catalog/admin/products/{id}/variants` | `{"size":"M","color":"Olive","variantSKU":"STORE-SMOKE-M","stockQuantity":2,"priceOverride":135}` |
| `POST /api/catalog/admin/products/{id}/variants` | `{"size":"L","color":"Olive","variantSKU":"STORE-SMOKE-L","stockQuantity":0}` |
| `PUT /api/catalog/admin/products/{id}/status` | `{"isActive":true}` |

## Run the browser test

From `ecommerce-frontend`, set the product ID and start the live suite. Use a Node version supported by the storefront and Chromium installed through Playwright or configured with `NORTHSTAR_CHROMIUM_PATH`.

```powershell
$env:NORTHSTAR_SMOKE_PRODUCT_ID = '<productId>'
npm run test:e2e:live
```

The test starts Angular on port 4312. It advances the browser clock near the server-issued token expiry to trigger refresh. It checks the backend's cart totals and its stock conflict response, and verifies the old password fails after a successful change. Every run creates a unique customer in the designated database.
