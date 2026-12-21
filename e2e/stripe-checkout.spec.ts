import { expect, Page, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { randomUUID } from 'node:crypto';

const password = 'Fixture-Password-21';

async function registerSignInAndAddToBag(page: Page) {
  const email = 'stripe-e2e-' + randomUUID() + '@example.test';
  await page.goto('/products/11111111-1111-4111-8111-111111111111');
  await page.getByText('M / Olive', { exact: true }).click();
  await page.getByRole('button', { name: 'Add to bag' }).click();
  await expect(page).toHaveURL(/sign-in.*returnUrl/);
  await page.getByRole('link', { name: 'Create an account' }).click();
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText(/Account created/)).toBeVisible();
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByText('Added to your bag.')).toBeVisible();
  return email;
}

async function signIn(page: Page, email: string) {
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

async function fillCheckoutAndPlaceOrder(page: Page) {
  await page.getByRole('navigation', { name: 'Account and shopping' }).getByRole('link', { name: /Shopping bag/ }).click();
  await page.getByRole('link', { name: 'Proceed to checkout' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Checkout' })).toBeVisible();

  await page.getByLabel('Full name').fill('Jane Doe');
  await page.getByLabel('Street address').fill('123 Nile Street');
  await page.getByLabel('City').fill('Cairo');
  await page.getByLabel('Postal code').fill('11511');
  await page.getByLabel('Country').fill('Egypt');

  let placedPayload: {
    order: { id: string; orderNumber: string };
    payment: { checkoutUrl: string; sessionId: string };
  } | null = null;

  await page.route('**/api/checkout/place-order', async route => {
    const response = await route.fetch();
    expect(response.status()).toBe(201);
    placedPayload = await response.json();
    await route.fulfill({ response });
  });

  await page.getByRole('button', { name: 'Place order' }).click();
  await expect(page.getByRole('heading', { name: 'Mock Stripe Hosted Checkout' })).toBeVisible();
  await page.unroute('**/api/checkout/place-order');
  expect(placedPayload).not.toBeNull();
  return placedPayload!;
}

test('places order, redirects to Stripe Checkout, and polls /checkout/success until webhook confirmation', async ({ page }, info) => {
  let redirectedStripeUrl = '';
  await page.route('https://checkout.stripe.com/**', async route => {
    redirectedStripeUrl = route.request().url();
    await route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<!doctype html><html><body><h1>Mock Stripe Hosted Checkout</h1></body></html>',
    });
  });

  const email = await registerSignInAndAddToBag(page);
  const placed = await fillCheckoutAndPlaceOrder(page);

  await expect(page.getByRole('heading', { name: 'Mock Stripe Hosted Checkout' })).toBeVisible();
  expect(redirectedStripeUrl).toBe(placed.payment.checkoutUrl);
  expect(redirectedStripeUrl).toMatch(/^https:\/\/checkout\.stripe\.com\/c\/pay\/cs_test_/);

  // Return from Stripe Checkout -> sign-in preserves returnUrl with session_id & order_id
  await page.goto(`/checkout/success?session_id=${placed.payment.sessionId}&order_id=${placed.order.id}`);
  await expect(page).toHaveURL(/\/sign-in\?returnUrl=/);
  await expect(page.getByText('Sign in to check your payment status and view your order.')).toBeVisible();
  await signIn(page, email);

  await expect(page).toHaveURL(new RegExp(`/checkout/success\\?session_id=${placed.payment.sessionId}`));
  // Transitions from Pending -> Succeeded across polled responses
  await expect(page.getByRole('heading', { level: 1, name: 'Thank you for your order' })).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText(placed.order.orderNumber)).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Account and shopping' }).getByRole('link', { name: 'Shopping bag, 0 items' })).toBeVisible();

  if (info.project.name === 'desktop') {
    const a11y = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(a11y.violations).toEqual([]);
  }

  await page.getByRole('link', { name: 'View order details' }).click();
  await expect(page).toHaveURL(`/orders/${placed.order.id}`);
  await expect(page.getByRole('heading', { level: 1, name: placed.order.orderNumber })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Complete payment' })).toHaveCount(0);
});

test('supports /checkout/cancel resume payment, /orders Complete payment, and cancelling unpaid orders', async ({ page }) => {
  const redirectedUrls: string[] = [];
  await page.route('https://checkout.stripe.com/**', async route => {
    redirectedUrls.push(route.request().url());
    await route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<!doctype html><html><body><h1>Mock Stripe Hosted Checkout</h1></body></html>',
    });
  });

  const email = await registerSignInAndAddToBag(page);
  const placed = await fillCheckoutAndPlaceOrder(page);
  await expect(page.getByRole('heading', { name: 'Mock Stripe Hosted Checkout' })).toBeVisible();

  // Customer clicks Back / Cancel on Stripe Checkout -> /checkout/cancel?order_id=...
  await page.goto(`/checkout/cancel?order_id=${placed.order.id}`);
  await expect(page).toHaveURL(/\/sign-in\?returnUrl=/);
  await signIn(page, email);

  await expect(page).toHaveURL(`/checkout/cancel?order_id=${placed.order.id}`);
  await expect(page.getByText(/have not been charged/i)).toBeVisible();
  await expect(page.getByText(placed.order.orderNumber)).toBeVisible();

  // Verify resuming payment calls POST /api/payments/orders/{orderId}/checkout-session and redirects to Stripe
  await page.getByRole('button', { name: 'Resume payment with Stripe' }).click();
  await expect(page.getByRole('heading', { name: 'Mock Stripe Hosted Checkout' })).toBeVisible();
  expect(redirectedUrls).toHaveLength(2);
  expect(redirectedUrls[1]).toBe(placed.payment.checkoutUrl);

  // Return to Order Details -> verify "Complete payment" action is available for PendingPayment
  await page.goto(`/orders/${placed.order.id}`);
  await signIn(page, email);
  await expect(page.getByRole('heading', { level: 1, name: placed.order.orderNumber })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Complete payment' })).toBeVisible();

  // Navigate to /checkout/cancel while signed in and cancel the unpaid order
  await page.goto(`/checkout/cancel?order_id=${placed.order.id}`);
  await signIn(page, email);
  await page.getByRole('button', { name: 'Cancel order' }).click();
  await expect(page.getByText(/reserved inventory has been released/i)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Resume payment with Stripe' })).toHaveCount(0);
});
