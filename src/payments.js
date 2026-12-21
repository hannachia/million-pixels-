// Stripe Checkout integration.
//
// Flow:
//   1. POST /api/orders reserves the pixels and creates a Checkout Session
//      (price = pixels × PRICE_PER_PIXEL_CENTS) that expires in 30 minutes.
//   2. The buyer pays on Stripe's hosted page.
//   3. Stripe calls POST /api/stripe/webhook (checkout.session.completed) and the
//      success page also asks us to check the session, whichever comes first
//      publishes the pixels. Both paths are idempotent.
//   4. checkout.session.expired (or the 30-minute sweeper) releases the pixels.
//
// Without STRIPE_SECRET_KEY the app runs in TEST MODE: checkout is simulated by
// /mock-checkout.html so you can try the whole flow locally.
import Stripe from 'stripe';
import { config } from './config.js';
import { db, now } from './db.js';
import { getOrder, markPaid, markProcessing, releaseOrder } from './orders.js';

function stripeOptions() {
  if (!config.stripeApiBase) return undefined;
  const u = new URL(config.stripeApiBase);
  return { host: u.hostname, port: u.port, protocol: u.protocol.replace(':', '') };
}

export const stripe = config.stripeSecretKey ? new Stripe(config.stripeSecretKey, stripeOptions()) : null;

if (stripe && !config.stripeWebhookSecret) {
  console.warn('[stripe] STRIPE_WEBHOOK_SECRET is not set: webhooks will be rejected. ' +
    'Orders still complete when buyers return to the site, but set it before going live.');
}

function describe(order, uploads) {
  if (order.layout === 'feature') return `${uploads[0]?.shopName || 'Your shop'}: seen like a grand shop on the map, in the search, the walks and the photo tour`;
  if (order.layout === 'shop') return `${uploads[0].shopName || 'A shop'}: ${order.pixel_count.toLocaleString('en-US')} pixels at (${uploads[0].x}, ${uploads[0].y}), with your photo across it`;
  if (order.layout === 'block') {
    const u = uploads[0];
    return `Photo across a ${u.w}×${u.h} block at (${u.x}, ${u.y})`;
  }
  const coords = uploads.slice(0, 6).map((u) => `(${u.x}, ${u.y})`).join(', ');
  return `${uploads.length} photo${uploads.length === 1 ? '' : 's'} at ${coords}${uploads.length > 6 ? ', …' : ''}`;
}

/**
 * Create the Checkout Session. `lines` are what is bought, [{ quantity, unitCents, name }]:
 * a shop's pixels in its rectangle at the full price, and any others at the lower one.
 */
export async function createCheckout(order, uploads, lines = [{ quantity: order.pixel_count, unitCents: config.priceCents, name: 'Pixel on The Million Pixel Project' }]) {
  if (!stripe) {
    return { url: `${config.baseUrl}/mock-checkout.html?order=${order.id}`, sessionId: null };
  }
  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    // Payment methods (cards, Apple Pay, Google Pay…) come from the Stripe Dashboard settings. Stripe removed
    // `payment_method_types` in API 2026-09-30; STRIPE_ALLOWED_PAYMENT_METHODS can still restrict them.
    ...(config.stripeAllowedPaymentMethods.length ? { allowed_payment_method_types: config.stripeAllowedPaymentMethods } : {}),
    line_items: lines.filter((l) => l.quantity > 0).map((l) => ({
      quantity: l.quantity,
      price_data: {
        currency: config.currency,
        unit_amount: l.unitCents,
        product_data: {
          name: l.name,
          description: describe(order, uploads),
          ...(config.stripeAutomaticTax ? { tax_code: 'txcd_10000000' } : {}),
        },
        ...(config.stripeAutomaticTax ? { tax_behavior: 'exclusive' } : {}),
      },
    })),
    client_reference_id: order.id,
    metadata: { order_id: order.id },
    payment_intent_data: { metadata: { order_id: order.id } },
    // Stripe requires at least 30 minutes; one extra minute absorbs clock skew.
    expires_at: Math.floor(now() / 1000) + (config.reservationMinutes + 1) * 60,
    success_url: `${config.baseUrl}/?order=${order.id}&checkout=success`,
    cancel_url: `${config.baseUrl}/?order=${order.id}&checkout=cancelled`,
    ...(config.stripeAutomaticTax ? { automatic_tax: { enabled: true } } : {}),
  });
  return { url: session.url, sessionId: session.id };
}

const paymentIntentId = (s) => (typeof s.payment_intent === 'string' ? s.payment_intent : s.payment_intent?.id) ?? null;

/**
 * Refund (part of) an order. Pass amountCents = null to refund everything that is
 * left (including any tax Stripe added). In test mode this only records the refund.
 */
export async function refund(order, amountCents, reason, idempotencyKey) {
  const charged = order.paid_cents ?? order.amount_cents;
  const remaining = charged - order.refunded_cents;
  const amount = amountCents == null ? remaining : Math.min(amountCents, remaining);
  if (amount <= 0) return null;
  let refundId = 'test_mode_refund';
  let refunded = amount;
  if (stripe) {
    if (!order.stripe_payment_intent) throw new Error('Order has no Stripe payment to refund');
    const r = await stripe.refunds.create(
      {
        payment_intent: order.stripe_payment_intent,
        ...(amount < remaining ? { amount } : {}), // omit for a full refund
        metadata: { order_id: order.id, reason: (reason || '').slice(0, 400) },
      },
      idempotencyKey ? { idempotencyKey } : undefined,
    );
    refundId = r.id;
    refunded = r.amount ?? amount;
  }
  db.prepare('UPDATE orders SET refunded_cents = refunded_cents + ? WHERE id = ?').run(refunded, order.id);
  return refundId;
}

/** Refund an order whose pixels could not be published. Safe to call repeatedly. */
export async function refundConflict(orderId) {
  const order = getOrder(orderId);
  if (!order || order.status !== 'conflict') return;
  console.warn(`[stripe] order ${orderId} was paid but its pixels are no longer available; refunding`);
  await refund(order, null, 'Pixels were no longer available', `conflict-refund-${orderId}`);
  db.prepare("UPDATE orders SET status = 'refunded' WHERE id = ? AND status = 'conflict'").run(orderId);
}

/** A Checkout Session has been paid: publish the order (or refund if the pixels are gone). */
export async function fulfillSession(session) {
  const orderId = session.metadata?.order_id || session.client_reference_id;
  if (!orderId) return;
  const res = markPaid(orderId, {
    email: session.customer_details?.email,
    paymentIntent: paymentIntentId(session),
    paidCents: session.amount_total ?? null,
  });
  // Also retries a refund that failed on an earlier attempt (the error makes Stripe resend the event).
  if (res.result === 'conflict' || res.order?.status === 'conflict') await refundConflict(orderId);
}

/** Ask Stripe for the latest state of an order's session (used by the success page). */
export async function syncOrder(order) {
  if (!stripe || !order.stripe_session_id || !['pending', 'processing'].includes(order.status)) return;
  const s = await stripe.checkout.sessions.retrieve(order.stripe_session_id);
  if (s.status === 'complete' && ['paid', 'no_payment_required'].includes(s.payment_status)) {
    await fulfillSession(s);
  } else if (s.status === 'complete') {
    markProcessing(order.id, { email: s.customer_details?.email, paymentIntent: paymentIntentId(s) });
  } else if (s.status === 'expired') {
    releaseOrder(order.id, 'expired');
  }
  return s;
}

/** Buyer clicked "back" on the Stripe page: give the pixels back straight away. */
export async function cancelOrder(order) {
  if (order.status !== 'pending') return;
  if (stripe && order.stripe_session_id) {
    try {
      await stripe.checkout.sessions.expire(order.stripe_session_id);
    } catch {
      // Already completed or expired, or Stripe is unreachable. Only release the
      // pixels once Stripe confirms the session can no longer be paid; otherwise
      // the 30-minute sweeper releases them.
      const s = await syncOrder(order).catch(() => null);
      if (s?.status === 'expired') releaseOrder(order.id, 'cancelled');
      return;
    }
  }
  releaseOrder(order.id, 'cancelled');
}

export async function webhookHandler(req, res) {
  if (!stripe || !config.stripeWebhookSecret) {
    return res.status(503).send('Stripe webhooks are not configured');
  }
  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, req.headers['stripe-signature'], config.stripeWebhookSecret);
  } catch (err) {
    return res.status(400).send(`Webhook signature verification failed: ${err.message}`);
  }

  const fresh = db
    .prepare('INSERT OR IGNORE INTO webhook_events (id, type, received_at) VALUES (?, ?, ?)')
    .run(event.id, event.type, now()).changes;
  if (!fresh) return res.json({ received: true, duplicate: true });

  try {
    const s = event.data.object;
    const orderId = s.metadata?.order_id || s.client_reference_id;
    switch (event.type) {
      case 'checkout.session.completed':
        if (['paid', 'no_payment_required'].includes(s.payment_status)) await fulfillSession(s);
        else markProcessing(orderId, { email: s.customer_details?.email, paymentIntent: paymentIntentId(s) });
        break;
      case 'checkout.session.async_payment_succeeded':
        await fulfillSession(s);
        break;
      case 'checkout.session.async_payment_failed':
        releaseOrder(orderId, 'cancelled');
        break;
      case 'checkout.session.expired':
        releaseOrder(orderId, 'expired');
        break;
      default:
        break;
    }
  } catch (err) {
    // Let Stripe retry this event.
    db.prepare('DELETE FROM webhook_events WHERE id = ?').run(event.id);
    console.error('[stripe] webhook handling failed', err);
    return res.status(500).send('Webhook handler error');
  }
  res.json({ received: true });
}
