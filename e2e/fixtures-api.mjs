// Isolated fixture server. This module is outside the Angular source tree.
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';

const productId = '11111111-1111-4111-8111-111111111111';
const variantId = '22222222-2222-4222-8222-222222222222';
const category = { id: '33333333-3333-4333-8333-333333333333', name: 'Test outerwear', parentCategoryId: null };
const brand = { id: '44444444-4444-4444-8444-444444444444', name: 'Fixture Studio' };
const asset = 'http://127.0.0.1:4310/images/everyday-edit-640.jpg';
const summary = {
  id: productId, name: 'Fixture Field Jacket', sku: 'TEST-001', basePrice: 150,
  discountPrice: 125, isFeatured: true, isActive: true, averageRating: 4.33, version: 'fixture',
  categoryId: category.id, categoryName: category.name, brandId: brand.id, brandName: brand.name,
  createdAt: '2026-01-01T00:00:00Z', deletedAt: null, mainImageUrl: asset, isInStock: true,
};
const { mainImageUrl: _summaryImage, isInStock: _summaryStock, ...detailBase } = summary;
const detail = {
  ...detailBase, description: 'Cotton field jacket for the isolated storefront test suite.',
  reviewCount: 6, updatedAt: null, images: [{ id: brand.id, imageUrl: asset, sortOrder: 0, isMain: true }],
  variants: [
    { id: variantId, size: 'M', color: 'Olive', variantSKU: 'TEST-001-M', priceOverride: 135, stockQuantity: 4, isActive: true, imageIds: [brand.id] },
    { id: '55555555-5555-4555-8555-555555555555', size: 'L', color: 'Olive', variantSKU: 'TEST-001-L', priceOverride: null, stockQuantity: 2, isActive: true, imageIds: [] },
    { id: '66666666-6666-4666-8666-666666666666', size: 'S', color: 'Olive', variantSKU: 'TEST-001-S', priceOverride: null, stockQuantity: 0, isActive: true, imageIds: [] },
  ],
};
const lowerRated = {
  ...summary, id: '88888888-8888-4888-8888-888888888888', name: 'Fixture Rain Coat', sku: 'TEST-002',
  isFeatured: false, averageRating: 3,
};
const unrated = {
  ...summary, id: '99999999-9999-4999-8999-999999999999', name: 'Fixture Linen Shirt', sku: 'TEST-003',
  isFeatured: false, averageRating: 0,
};
const products = [unrated, lowerRated, summary];
const jacketReviews = [5, 5, 5, 4, 4, 3].map((rating, index) => ({
  id: `00000000-0000-4000-8000-00000000000${index + 1}`,
  rating, userId: null, createdAt: `2026-02-0${6 - index}T00:00:00Z`,
  comment: index === 0 ? 'Roomy enough for a sweater.' : index === 5 ? 'Sleeves run long.' : 'Comfortable jacket.',
}));
const reviewsByProduct = new Map([
  [productId, jacketReviews],
  [lowerRated.id, [{ ...jacketReviews[5], comment: 'Good in light rain.' }]],
  [unrated.id, []],
]);
const sessions = new Map();
const credentials = new Map();
const page = (items, page = 1, pageSize = 20) => ({ items: items.slice((page - 1) * pageSize, page * pageSize), page, pageSize, totalCount: items.length });

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1:4311');
  const { pathname: path, searchParams: params } = url;
  const method = req.method;
  const json = (body, status = 200) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(body === undefined ? undefined : JSON.stringify(body));
  };
  const issue = (status, code, message, field) => json({ status, errors: [{ code, message, field }] }, status);
  let body = {};
  try {
    if (method === 'POST' || method === 'PUT') {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const raw = Buffer.concat(chunks).toString();
      body = raw ? JSON.parse(raw) : {};
    }
  } catch {
    return issue(400, 'http.binding', 'Invalid test request.');
  }

  if (path === '/test-ready') return json({});
  if (path === '/api/catalog/categories') return json([category]);
  if (path === '/api/catalog/brands') return json([brand]);
  if (path === '/api/catalog/products') {
    const q = params.get('search')?.toLowerCase();
    if (q === 'unavailable') return issue(503, 'http.503', 'Fixture outage.');
    const items = products.filter(item => (!q || item.name.toLowerCase().includes(q)) &&
      (!params.has('categoryId') || item.categoryId === params.get('categoryId')) &&
      (!params.has('isFeatured') || String(item.isFeatured) === params.get('isFeatured')));
    if (params.get('sort') === 'AverageRating') {
      const direction = params.get('descending') === 'false' ? 1 : -1;
      items.sort((a, b) => direction * (a.averageRating - b.averageRating));
    }
    return json(page(items, Number(params.get('page') || 1), Number(params.get('pageSize') || 20)));
  }
  if (path.startsWith('/api/catalog/products/')) {
    const [, , , , id, resource] = path.split('/');
    const product = products.find(item => item.id === id);
    if (!product) return issue(404, 'catalog.not_found', 'Product not found.');
    const reviews = reviewsByProduct.get(id);
    if (resource === 'reviews') {
      return json({
        productId: id, version: product.version,
        reviews: page(reviews, Number(params.get('page') || 1), Number(params.get('pageSize') || 20)),
      });
    }
    if (id === productId) return json(detail);
    const { mainImageUrl: _img, isInStock: _stock, ...productDetailBase } = product;
    return json({ ...detail, ...productDetailBase, description: product.name, reviewCount: reviews.length, variants: [] });
  }
  if (path === '/api/auth/register' && method === 'POST') {
    credentials.set(body.email, body.password);
    return json({ id: body.email, email: body.email, roles: ['Customer'] }, 201);
  }
  if (path === '/api/auth/login' && method === 'POST') {
    if (credentials.get(body.email) !== body.password || !body.password) return issue(401, 'auth.invalid_credentials', 'Credentials were not verified.');
    const accessToken = randomUUID();
    const refreshToken = randomUUID();
    sessions.set(accessToken, {
      email: body.email,
      refreshToken,
      quantity: 0,
      saved: false,
      orders: new Map(),
      paymentsBySession: new Map(),
      paymentsByOrder: new Map(),
    });
    return json({
      accessToken, refreshToken, accessTokenExpiresAt: new Date(Date.now() + 600_000).toISOString(),
      refreshTokenExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
    });
  }

  const token = req.headers.authorization?.replace(/^Bearer /, '');
  const session = sessions.get(token);
  if (!session) return issue(401, 'http.401', 'Sign-in required.');
  if (path === '/api/auth/me') return json({ id: session.email, email: session.email, roles: ['Customer'] });
  if (path === '/api/auth/logout' && method === 'POST' && body.refreshToken === session.refreshToken) {
    sessions.delete(token);
    return json();
  }
  if (path === '/api/cart' && method === 'GET') {
    return json({
      id: brand.id,
      items: session.quantity ? [{
        id: category.id, productId, variantId, productName: summary.name, productImageUrl: asset,
        variantSize: 'M', variantColor: 'Olive',
        quantity: session.quantity, unitPrice: 135, subtotal: session.quantity * 135, isAvailable: true,
      }] : [],
      total: session.quantity * 135,
    });
  }
  if (path === '/api/cart/items' && method === 'POST' && body.productId === productId && body.variantId === variantId) {
    session.quantity += body.quantity;
    return json({ cartId: brand.id, itemId: category.id });
  }
  if (path === '/api/cart/items/' + category.id) {
    if (method === 'PUT' && body.quantity > 4) {
      return issue(409, 'cart.quantity_unavailable', 'The requested quantity exceeds the available quantity.', 'quantity');
    }
    if (method === 'PUT') session.quantity = body.quantity;
    if (method === 'DELETE') session.quantity = 0;
    return json({ cartId: brand.id, itemId: category.id });
  }
  if (path === '/api/wishlist' && method === 'GET') {
    const items = session.saved ? [{
      productId, productName: summary.name, productImageUrl: asset,
      isAvailable: true, addedAt: '2026-01-01T00:00:00Z',
    }] : [];
    return json({ id: brand.id, ...page(items, Number(params.get('page')), Number(params.get('pageSize'))) });
  }
  if (path === '/api/wishlist/items' && method === 'POST' && body.productId === productId) {
    session.saved = true;
    return json({ wishlistId: brand.id, productId });
  }
  if (path === '/api/wishlist/items/' + productId && method === 'DELETE') {
    session.saved = false;
    return json({ wishlistId: brand.id, productId });
  }

  const buildCheckoutSummary = (shippingMethodCode = 'standard', couponCode = null) => {
    const subtotal = session.quantity * 135;
    const shippingCost = shippingMethodCode === 'express' ? 25 : 0;
    const discountAmount = couponCode?.toUpperCase() === 'WELCOME10' ? Number((subtotal * 0.1).toFixed(2)) : 0;
    const taxAmount = Number(((subtotal - discountAmount) * 0.08).toFixed(2));
    const totalAmount = Number((subtotal - discountAmount + shippingCost + taxAmount).toFixed(2));
    return {
      items: [{
        productId,
        productVariantId: variantId,
        productName: summary.name,
        productSku: summary.sku,
        variantSku: 'TEST-001-M',
        size: 'M',
        color: 'Olive',
        imageUrl: asset,
        quantity: session.quantity,
        unitPrice: 135,
        cartUnitPrice: 135,
        lineTotal: subtotal,
        availableQuantity: 4,
        isAvailable: true,
        priceChanged: false,
        availabilityIssue: null,
      }],
      shippingMethodCode,
      shippingMethodName: shippingMethodCode === 'express' ? 'Express Shipping' : 'Standard Shipping',
      appliedCouponCode: discountAmount > 0 ? 'WELCOME10' : null,
      subtotal,
      discountAmount,
      shippingCost,
      taxAmount,
      totalAmount,
      currency: 'USD',
      canPlaceOrder: true,
      hasPriceChanges: false,
      availableShippingMethods: [
        { code: 'standard', displayName: 'Standard Shipping', cost: 0, isFree: true },
        { code: 'express', displayName: 'Express Shipping', cost: 25, isFree: false },
      ],
    };
  };

  // Persist orders/payments across sign-ins for the same fixture user email
  const accountStore = credentials.get(session.email + ':store') ?? (() => {
    const created = { orders: new Map(), paymentsBySession: new Map(), paymentsByOrder: new Map() };
    credentials.set(session.email + ':store', created);
    return created;
  })();

  if (path === '/api/checkout/summary' && method === 'GET') {
    if (!session.quantity) return issue(409, 'orders.empty_cart', 'Your shopping bag is empty.');
    return json(buildCheckoutSummary(params.get('shippingMethodCode') || 'standard', params.get('couponCode')));
  }
  if (path === '/api/checkout/validate' && method === 'POST') {
    if (!session.quantity) return issue(409, 'orders.empty_cart', 'Your shopping bag is empty.');
    return json({ isValid: true, summary: buildCheckoutSummary(body.shippingMethodCode || 'standard', body.couponCode) });
  }
  if (path === '/api/checkout/place-order' && method === 'POST') {
    if (!session.quantity) return issue(409, 'orders.empty_cart', 'Your shopping bag is empty.');
    const checkout = buildCheckoutSummary(body.shippingMethodCode || 'standard', body.couponCode);
    const orderId = randomUUID();
    const paymentId = randomUUID();
    const sessionId = 'cs_test_' + orderId.replace(/-/g, '').slice(0, 16);
    const checkoutUrl = 'https://checkout.stripe.com/c/pay/' + sessionId;
    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 30 * 60_000).toISOString();
    const order = {
      id: orderId,
      orderNumber: 'NS-20261202-' + orderId.slice(0, 8).toUpperCase(),
      customerId: session.email,
      status: 1, // PendingPayment
      paymentStatus: 1, // Pending
      shippingAddress: body.shippingAddress,
      billingAddress: body.billingAddress ?? null,
      shippingMethodCode: checkout.shippingMethodCode,
      shippingMethodName: checkout.shippingMethodName,
      couponCode: checkout.appliedCouponCode,
      subtotal: checkout.subtotal,
      discountAmount: checkout.discountAmount,
      shippingCost: checkout.shippingCost,
      taxAmount: checkout.taxAmount,
      totalAmount: checkout.totalAmount,
      currency: checkout.currency,
      reservationId: randomUUID(),
      reservationExpiresAt: expiresAt,
      paymentProvider: 'stripe',
      paymentIntentId: sessionId,
      paymentFailureReason: null,
      cancellationReason: null,
      refundReason: null,
      shippingCarrier: null,
      shippingTrackingNumber: null,
      createdAt: now,
      updatedAt: null,
      paidAt: null,
      processingStartedAt: null,
      shippedAt: null,
      deliveredAt: null,
      cancelledAt: null,
      refundedAt: null,
      items: checkout.items.map(item => ({
        id: randomUUID(),
        productId: item.productId,
        productVariantId: item.productVariantId,
        productName: item.productName,
        productSku: item.productSku,
        variantSku: item.variantSku,
        effectiveSku: item.variantSku || item.productSku,
        size: item.size,
        color: item.color,
        imageUrl: item.imageUrl,
        unitPrice: item.unitPrice,
        quantity: item.quantity,
        lineTotal: item.lineTotal,
        currency: checkout.currency,
      })),
    };
    const paymentRecord = {
      id: paymentId,
      orderId,
      orderNumber: order.orderNumber,
      customerId: session.email,
      provider: 'stripe',
      status: 1, // Pending
      amount: order.totalAmount,
      currency: order.currency,
      sessionId,
      paymentIntentId: null,
      refundId: null,
      checkoutUrl,
      failureCode: null,
      failureReason: null,
      failureCount: 0,
      createdAt: now,
      expiresAt,
      completedAt: null,
      failedAt: null,
      expiredAt: null,
      cancelledAt: null,
      refundedAt: null,
      _pollCount: 0,
    };
    accountStore.orders.set(orderId, order);
    accountStore.paymentsByOrder.set(orderId, paymentRecord);
    accountStore.paymentsBySession.set(sessionId, paymentRecord);
    session.quantity = 0;

    return json({
      order,
      payment: {
        provider: 'stripe',
        paymentIntentId: sessionId,
        clientSecret: null,
        status: 'pending',
        checkoutUrl,
        sessionId,
        expiresAtUtc: expiresAt,
      },
    }, 201);
  }
  if (path === '/api/orders' && method === 'GET') {
    const items = Array.from(accountStore.orders.values()).map(o => ({
      id: o.id,
      orderNumber: o.orderNumber,
      customerId: o.customerId,
      status: o.status,
      paymentStatus: o.paymentStatus,
      itemCount: o.items.reduce((sum, i) => sum + i.quantity, 0),
      subtotal: o.subtotal,
      discountAmount: o.discountAmount,
      shippingCost: o.shippingCost,
      taxAmount: o.taxAmount,
      totalAmount: o.totalAmount,
      currency: o.currency,
      createdAt: o.createdAt,
      paidAt: o.paidAt,
      shippedAt: o.shippedAt,
      deliveredAt: o.deliveredAt,
      cancelledAt: o.cancelledAt,
      refundedAt: o.refundedAt,
    }));
    return json(page(items, Number(params.get('page') || 1), Number(params.get('pageSize') || 10)));
  }
  if (path.startsWith('/api/orders/')) {
    const [, , , orderId, action] = path.split('/');
    const order = accountStore.orders.get(orderId);
    if (!order) return issue(404, 'orders.not_found', 'Order not found.');
    if (method === 'GET' && !action) return json(order);
    if (method === 'POST' && action === 'cancel') {
      if (order.status !== 1) return issue(409, 'orders.invalid_status_transition', 'Order cannot be cancelled in its current status.');
      order.status = 6; // Cancelled
      order.paymentStatus = 6; // Cancelled
      order.cancellationReason = body.reason || 'Cancelled';
      order.cancelledAt = new Date().toISOString();
      const payment = accountStore.paymentsByOrder.get(orderId);
      if (payment) {
        payment.status = 6; // Cancelled
        payment.checkoutUrl = null;
        payment.cancelledAt = order.cancelledAt;
      }
      return json(order);
    }
  }
  if (path.startsWith('/api/payments/sessions/') && method === 'GET') {
    const sessionId = decodeURIComponent(path.slice('/api/payments/sessions/'.length));
    const payment = accountStore.paymentsBySession.get(sessionId);
    if (!payment) return issue(404, 'payments.not_found', 'Payment session not found.');
    payment._pollCount += 1;
    // Simulate webhook confirmation arriving on the 2nd poll while Pending
    if (payment.status === 1 && payment._pollCount >= 2) {
      payment.status = 3; // Succeeded
      payment.completedAt = new Date().toISOString();
      payment.checkoutUrl = null;
      const order = accountStore.orders.get(payment.orderId);
      if (order && order.status === 1) {
        order.status = 2; // Paid
        order.paymentStatus = 3; // Captured
        order.paidAt = payment.completedAt;
      }
    }
    return json({
      paymentId: payment.id,
      orderId: payment.orderId,
      orderNumber: payment.orderNumber,
      sessionId: payment.sessionId,
      status: payment.status,
      isConfirmedByWebhook: payment.status === 3 || payment.status === 7,
      amount: payment.amount,
      currency: payment.currency,
      completedAt: payment.completedAt,
    });
  }
  if (path.startsWith('/api/payments/orders/')) {
    const [, , , , orderId, action] = path.split('/');
    const order = accountStore.orders.get(orderId);
    const payment = accountStore.paymentsByOrder.get(orderId);
    if (method === 'GET' && !action) {
      if (!payment) return issue(404, 'payments.not_found', 'Payment not found.');
      const { _pollCount, ...dto } = payment;
      return json(dto);
    }
    if (method === 'POST' && action === 'checkout-session') {
      if (!order) return issue(404, 'payments.order_not_found', 'Order not found.');
      if (order.status !== 1 || !payment) return issue(409, 'payments.order_not_payable', 'The order is not in a payable state.');
      return json({
        paymentId: payment.id,
        orderId: payment.orderId,
        provider: payment.provider,
        paymentReference: payment.sessionId,
        sessionId: payment.sessionId,
        checkoutUrl: payment.checkoutUrl || ('https://checkout.stripe.com/c/pay/' + payment.sessionId),
        paymentIntentId: payment.paymentIntentId,
        status: 'pending',
        amount: payment.amount,
        currency: payment.currency,
        expiresAtUtc: payment.expiresAt,
      });
    }
  }
  return issue(404, 'http.404', 'No fixture configured.');
});
server.listen(4311, '127.0.0.1');
