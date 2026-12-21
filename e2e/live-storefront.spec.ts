import { randomUUID } from 'node:crypto';
import { expect, Page, test } from '@playwright/test';
import type { Product } from '../src/app/core/api/catalog';
import type { Cart } from '../src/app/core/api/commerce';

const productId = process.env['NORTHSTAR_SMOKE_PRODUCT_ID'];
const apiOrigin = process.env['NORTHSTAR_API_ORIGIN'] || 'http://127.0.0.1:8080';

async function credentials(page: Page, email: string, password: string) {
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
}

function apiResponse(page: Page, path: string, method: string) {
  return page.waitForResponse(response =>
    new URL(response.url()).pathname === path && response.request().method() === method,
  );
}

test('customer commerce persists against the real ASP.NET Core API', async ({ page, request }) => {
  test.setTimeout(60_000);
  if (!productId || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(productId)) {
    throw new Error('Set NORTHSTAR_SMOKE_PRODUCT_ID to the dedicated storefront test product UUID.');
  }

  await expect(await request.get(apiOrigin + '/health/ready')).toBeOK();
  const productResponse = await request.get('/api/catalog/products/' + productId);
  await expect(productResponse).toBeOK();
  const product: Product = await productResponse.json();
  expect(product.sku).toBe('STORE-SMOKE');
  const available = product.variants.find(variant => variant.isActive && variant.stockQuantity === 2);
  const soldOut = product.variants.find(variant => variant.isActive && variant.stockQuantity === 0);
  if (!available || !soldOut) throw new Error('The dedicated storefront product needs an active two-unit variant and an active sold-out variant.');

  const email = 'storefront-smoke-' + randomUUID() + '@example.test';
  const firstPassword = 'Smoke-First!' + randomUUID();
  const newPassword = 'Smoke-Changed!' + randomUUID();
  const productPath = '/products/' + productId;
  await page.goto(productPath);
  await expect(page.getByRole('radio', { name: soldOut.size + ' / ' + soldOut.color + ' (sold out)' })).toBeDisabled();
  await page.getByText(available.size + ' / ' + available.color, { exact: true }).click();
  await page.getByRole('button', { name: 'Add to bag' }).click();
  await expect(page).toHaveURL(/sign-in.*returnUrl/);
  await page.getByRole('link', { name: 'Create an account' }).click();
  await credentials(page, email, firstPassword);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText(/Account created/)).toBeVisible();

  await credentials(page, email, firstPassword);
  const login = apiResponse(page, '/api/auth/login', 'POST');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  const loginResponse = await login;
  expect(loginResponse.ok()).toBe(true);
  const { accessTokenExpiresAt } = await loginResponse.json() as { accessTokenExpiresAt: string };
  await expect(page).toHaveURL(productPath + '?variant=' + available.id);
  await expect(page.getByRole('radio', { name: available.size + ' / ' + available.color })).toBeChecked();
  await expect(page.getByText('Added to your bag.')).toBeVisible();

  const actions = page.getByRole('navigation', { name: 'Account and shopping' });
  const refresh = apiResponse(page, '/api/auth/refresh', 'POST');
  await page.clock.setFixedTime(new Date(Date.parse(accessTokenExpiresAt) - 5_000));
  await page.getByRole('button', { name: 'Save ' + product.name }).click();
  expect((await refresh).ok()).toBe(true);
  await page.clock.setFixedTime(new Date());
  await expect(page.getByRole('button', { name: 'Save ' + product.name })).toHaveAttribute('aria-pressed', 'true');
  await actions.getByRole('link', { name: 'Saved items' }).click();
  await expect(page.getByRole('heading', { name: product.name })).toBeVisible();
  await page.getByRole('button', { name: 'Save ' + product.name }).click();
  await expect(page.getByRole('heading', { name: 'You haven’t saved any items' })).toBeVisible();

  await actions.getByRole('link', { name: 'Shopping bag, 1 item' }).click();
  await expect(page.getByText(available.size + ' / ' + available.color, { exact: true })).toBeVisible();
  const increase = page.getByRole('button', { name: /Increase quantity/ });
  const cartResponse = apiResponse(page, '/api/cart', 'GET');
  await increase.click();
  const cart: Cart = await (await cartResponse).json();
  const unitPrice = available.priceOverride ?? product.discountPrice ?? product.basePrice;
  expect(cart.items).toMatchObject([{ variantId: available.id, quantity: 2, unitPrice, subtotal: unitPrice * 2 }]);
  expect(cart.total).toBe(unitPrice * 2);
  await expect(actions.getByRole('link', { name: 'Shopping bag, 2 items' })).toBeVisible();
  const conflict = page.waitForResponse(response => new URL(response.url()).pathname.startsWith('/api/cart/items/') &&
    response.request().method() === 'PUT');
  await increase.click();
  expect((await conflict).status()).toBe(409);
  await expect(page.getByRole('alert')).toContainText(/available quantity/i);
  await expect(actions.getByRole('link', { name: 'Shopping bag, 2 items' })).toBeVisible();
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await page.getByRole('button', { name: 'Yes, remove' }).click();
  await expect(page.getByRole('heading', { name: 'Your bag is empty' })).toBeVisible();

  await actions.getByRole('link', { name: 'Your account' }).click();
  await expect(page.getByText(email)).toBeVisible();
  await page.getByLabel('Current password').fill(firstPassword);
  await page.getByLabel('New password').fill(newPassword);
  await page.getByRole('button', { name: 'Update password' }).click();
  await expect(page.getByText(/Password updated/)).toBeVisible();
  await credentials(page, email, firstPassword);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText(/could not be verified/i);
  await credentials(page, email, newPassword);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByText(email)).toBeVisible();

  const logout = apiResponse(page, '/api/auth/logout', 'POST');
  await page.getByRole('button', { name: 'Sign out' }).click();
  expect((await logout).ok()).toBe(true);
  await expect(actions.getByRole('link', { name: 'Sign in' })).toBeVisible();
});
