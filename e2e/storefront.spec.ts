import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { randomUUID } from 'node:crypto';

const product = 'Fixture Field Jacket';
const category = 'Test outerwear';
const password = 'Fixture-Password-21';

test('server-renders catalog and supports accessible responsive browsing', async ({ page, request }, info) => {
  const response = await request.get('/');
  expect(await response.text()).toContain(product);
  const errors: Error[] = [];
  const homeDetailRequests: string[] = [];
  page.on('pageerror', error => errors.push(error));
  const trackHomeDetailRequests = (req: { url: () => string }) => {
    const pathname = new URL(req.url()).pathname;
    if (/^\/api\/catalog\/products\/[^/]+$/.test(pathname)) homeDetailRequests.push(pathname);
  };
  page.on('request', trackHomeDetailRequests);
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await expect(page.getByRole('heading', { name: /Well dressed/ })).toBeVisible();
  expect(homeDetailRequests).toEqual([]);
  page.off('request', trackHomeDetailRequests);
  const snapshot = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(snapshot.violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);

  if (info.project.name !== 'desktop') {
    const menu = page.getByRole('button', { name: 'Shop menu' });
    await page.keyboard.press('Tab');
    await expect(menu).toBeFocused();
    await menu.press('Enter');
    await expect(page.getByRole('navigation', { name: 'Mobile shop' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toBeFocused();
  }

  await page.getByRole('region', { name: 'Shop by category' }).getByRole('link', { name: category }).click();
  await expect(page.getByRole('heading', { level: 1, name: category })).toBeVisible();
  await expect(page.getByLabel('Category', { exact: true })).toHaveValue('33333333-3333-4333-8333-333333333333');
  await page.getByLabel('Sort', { exact: true }).selectOption('price-low');
  await expect(page).toHaveURL(/sort=price-low/);
  await page.getByRole('searchbox', { name: 'Search products' }).fill('Field');
  await page.getByRole('searchbox', { name: 'Search products' }).press('Enter');
  await expect(page).toHaveURL(/search=Field/);
  await expect(page.getByText('Sorted by relevance')).toBeVisible();
  await page.getByRole('link', { name: new RegExp(product) }).click();
  await expect(page).toHaveTitle(product + ' | NorthStar');
  await expect(page.getByRole('radio', { name: 'S / Olive (sold out)' })).toBeDisabled();
  await page.getByText('M / Olive', { exact: true }).click();
  await expect(page.getByText('4 in stock for this option.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add to bag' })).toBeEnabled();
  if (info.project.name === 'desktop') {
    const details = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(details.violations).toEqual([]);
  }
  expect(errors).toEqual([]);
});

test('registers, signs in, manages saved items and updates the shopping bag', async ({ page }) => {
  const email = 'storefront-' + randomUUID() + '@example.test';
  await page.goto('/products/11111111-1111-4111-8111-111111111111');
  const add = page.getByRole('button', { name: 'Add to bag' });
  const mediumOlive = page.getByRole('radio', { name: 'M / Olive' });
  await expect(mediumOlive).not.toBeChecked();
  await add.click();
  await expect(page.getByText('Choose a size and color to add this item to your bag.')).toBeVisible();
  await expect(mediumOlive).toBeFocused();
  await page.getByText('M / Olive', { exact: true }).click();
  await page.getByRole('button', { name: 'Increase quantity' }).click();
  await add.click();
  await expect(page).toHaveURL(/sign-in.*returnUrl/);
  await page.getByRole('link', { name: 'Create an account' }).click();
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('Enter a valid email address.')).toBeVisible();
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText(/Account created/)).toBeVisible();
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: product, level: 1 })).toBeVisible();
  await expect(mediumOlive).toBeChecked();
  await expect(page.getByRole('group', { name: 'Quantity' }).getByText('2', { exact: true })).toBeVisible();
  await expect(page.getByText('Added to your bag.')).toBeVisible();
  await page.getByRole('button', { name: 'Save ' + product }).click();
  await expect(page.getByRole('button', { name: 'Save ' + product })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('navigation', { name: 'Account and shopping' }).getByRole('link', { name: 'Saved items' }).click();
  await expect(page.getByRole('heading', { name: product })).toBeVisible();
  await page.getByRole('button', { name: 'Save ' + product }).click();
  await expect(page.getByRole('heading', { name: 'You haven’t saved any items' })).toBeVisible();
  await page.getByRole('navigation', { name: 'Account and shopping' }).getByRole('link', { name: 'Shopping bag, 2 items' }).click();
  await expect(page.getByText('M / Olive')).toBeVisible();
  await page.getByRole('button', { name: /Increase quantity/ }).click();
  await expect(page.getByRole('link', { name: 'Shopping bag, 3 items' })).toBeVisible();
  await expect(page.getByText(/EGP\s*405\.00/).last()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Proceed to checkout' })).toBeVisible();
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await page.getByRole('button', { name: 'Yes, remove' }).click();
  await expect(page.getByRole('heading', { name: 'Your bag is empty' })).toBeVisible();
  await page.getByRole('navigation', { name: 'Account and shopping' }).getByRole('link', { name: 'Your account' }).click();
  await expect(page.getByText(email)).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: /Well dressed/ })).toBeVisible();
});

test('returns real HTTP 404s and handles unavailable and empty search results', async ({ page, request }) => {
  const missing = await request.get('/products/77777777-7777-4777-8777-777777777777');
  expect(missing.status()).toBe(404);
  expect(await missing.text()).toContain('Product not found');
  expect((await request.get('/missing')).status()).toBe(404);
  expect((await request.get('/account')).headers()['x-robots-tag']).toContain('noindex');
  await page.goto('/shop?q=unknown');
  await expect(page.getByText(/No products match/)).toBeVisible();
  await page.getByRole('searchbox').fill('unavailable');
  await page.getByRole('searchbox').press('Enter');
  await expect(page.getByRole('alert')).toContainText('temporarily unavailable');
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
});

test('shows ranked products and lets shoppers browse customer reviews', async ({ page, request }) => {
  const productPath = '/products/11111111-1111-4111-8111-111111111111';
  const response = await request.get(productPath);
  expect(await response.text()).toContain('Roomy enough for a sweater.');

  await page.goto('/');
  const highestRated = page.getByRole('region', { name: 'Highest-rated products' });
  await expect(highestRated.getByRole('heading', { level: 3 })).toHaveText([product, 'Fixture Rain Coat']);
  await expect(highestRated.getByText(/4\.33 out of 5/)).toBeVisible();
  await highestRated.getByRole('link', { name: new RegExp(product) }).click();

  await page.getByRole('link', { name: /4\.33 out of 5 6 reviews/ }).click();
  await expect(page).toHaveURL(productPath + '#customer-reviews');
  const reviews = page.getByRole('region', { name: 'Customer reviews' });
  await expect(reviews.getByText('Roomy enough for a sweater.')).toBeVisible();
  await expect(reviews.getByText('Feb 6, 2026')).toBeVisible();
  await expect(reviews.getByRole('button', { name: 'Previous reviews' })).toBeDisabled();
  await reviews.getByRole('button', { name: 'Next reviews' }).click();
  await expect(reviews.getByText('Sleeves run long.')).toBeVisible();
  await expect(reviews.getByRole('button', { name: 'Next reviews' })).toBeDisabled();
  await reviews.getByRole('button', { name: 'Previous reviews' }).click();
  await expect(reviews.getByText('Roomy enough for a sweater.')).toBeVisible();

  await page.goto('/products/99999999-9999-4999-8999-999999999999');
  await expect(reviews.getByText('No customer reviews yet.')).toBeVisible();
});
