/**
 * Helper to fire marketing tracking events on Facebook Pixel + Google Analytics 4.
 *
 * Dual-pixel strategy:
 *  - Per-restaurant pixels are scoped via fbq('trackSingle', pixelId, event).
 *  - The global platform pixel (window._flavorGlobalFbPixelId) ALSO receives every
 *    event so the super-admin sees data across all restaurants.
 *  - If the restaurant's pixel ID is the same as the global one, we fire only once
 *    to avoid double-counting.
 *
 * All functions are no-ops if the underlying script hasn't loaded yet — safe to
 * call from any customer-facing page without guards.
 */

type Money = number;

const safeFbq = (...args: unknown[]) => {
  try {
    (window as any).fbq?.(...args);
  } catch {
    /* swallow */
  }
};

const safeGtag = (...args: unknown[]) => {
  try {
    (window as any).gtag?.(...args);
  } catch {
    /* swallow */
  }
};

/**
 * Fire a Facebook event to the restaurant pixel AND the global platform pixel.
 * If both IDs are the same (or restaurant has none), falls back to fbq('track', ...)
 * which broadcasts to all initialized pixels.
 */
const fireFbEvent = (
  eventName: string,
  restaurantPixelId: string | null | undefined,
  payload?: Record<string, unknown>,
) => {
  const globalId = (window as any)._flavorGlobalFbPixelId as string | undefined;
  const restId   = restaurantPixelId || undefined;

  if (!restId && !globalId) {
    // No pixels configured — nothing to fire.
    return;
  }

  if (!restId) {
    // Only global pixel — broadcast.
    safeFbq('track', eventName, payload);
    return;
  }

  // Restaurant pixel is set.
  if (globalId && globalId !== restId) {
    // Different IDs — fire to each separately.
    safeFbq('trackSingle', restId,   eventName, payload);
    safeFbq('trackSingle', globalId, eventName, payload);
  } else {
    // Same ID, or no global configured — single targeted fire.
    safeFbq('trackSingle', restId, eventName, payload);
  }
};

/**
 * Fire a GA4 event to the restaurant measurement ID AND the global one.
 * Uses `send_to` so each property receives the event independently.
 */
const fireGaEvent = (
  eventName: string,
  restaurantGaId: string | null | undefined,
  params: Record<string, unknown> = {},
) => {
  const globalId = (window as any)._flavorGlobalGaId as string | undefined;
  const restId   = restaurantGaId || undefined;

  if (restId) {
    safeGtag('event', eventName, { ...params, send_to: restId });
    if (globalId && globalId !== restId) {
      safeGtag('event', eventName, { ...params, send_to: globalId });
    }
  } else if (globalId) {
    safeGtag('event', eventName, { ...params, send_to: globalId });
  } else {
    // No specific target — broadcast to all configured properties.
    safeGtag('event', eventName, params);
  }
};

/**
 * Fire-and-forget server-side log of a pixel event so super admin can see
 * per-restaurant event volume + revenue tracked. Never throws, never blocks UX.
 */
const logServerEvent = (payload: {
  restaurantId?: string | null;
  eventName: string;
  customerPhone?: string | null;
  value?: number | null;
  data?: Record<string, unknown>;
}) => {
  try {
    import('@/integrations/supabase/client').then(({ supabase }) => {
      (supabase as any).rpc('log_pixel_event', {
        _restaurant_id: payload.restaurantId || null,
        _event_name: payload.eventName,
        _customer_phone: payload.customerPhone || null,
        _value_bdt: payload.value ?? null,
        _event_data: payload.data || {},
        _source: 'browser',
        _page_url: typeof window !== 'undefined' ? window.location.href : null,
      });
    });
  } catch {
    /* swallow */
  }
};


/** Page view (e.g. menu opened after QR scan). */
export const trackPageView = (pixelId?: string | null, gaId?: string | null, restaurantId?: string | null) => {
  fireFbEvent('PageView', pixelId);
  fireGaEvent('page_view', gaId);
  logServerEvent({ restaurantId, eventName: 'PageView' });
};

/** Add-to-cart event with item details. */
export const trackAddToCart = (
  pixelId: string | null | undefined,
  gaId: string | null | undefined,
  payload: { name: string; price: Money; quantity?: number; itemId?: string; restaurantId?: string | null; customerPhone?: string | null },
) => {
  const value = payload.price * (payload.quantity ?? 1);
  fireFbEvent('AddToCart', pixelId, {
    content_name: payload.name,
    content_ids: payload.itemId ? [payload.itemId] : undefined,
    value,
    currency: 'BDT',
  });
  fireGaEvent('add_to_cart', gaId, {
    currency: 'BDT',
    value,
    items: [{ item_id: payload.itemId, item_name: payload.name, price: payload.price, quantity: payload.quantity ?? 1 }],
  });
  logServerEvent({
    restaurantId: payload.restaurantId,
    customerPhone: payload.customerPhone,
    eventName: 'AddToCart',
    value,
    data: { name: payload.name, itemId: payload.itemId, quantity: payload.quantity ?? 1 },
  });
};

/** Item details viewed (modal/detail open). */
export const trackViewContent = (
  pixelId: string | null | undefined,
  gaId: string | null | undefined,
  payload: { name: string; price?: Money; itemId?: string; restaurantId?: string | null; customerPhone?: string | null },
) => {
  fireFbEvent('ViewContent', pixelId, {
    content_name: payload.name,
    content_ids: payload.itemId ? [payload.itemId] : undefined,
    value: payload.price,
    currency: 'BDT',
  });
  fireGaEvent('view_item', gaId, {
    currency: 'BDT',
    value: payload.price,
    items: [{ item_id: payload.itemId, item_name: payload.name, price: payload.price }],
  });
  logServerEvent({
    restaurantId: payload.restaurantId,
    customerPhone: payload.customerPhone,
    eventName: 'ViewContent',
    value: payload.price ?? null,
    data: { name: payload.name, itemId: payload.itemId },
  });
};

/** Final order placed. */
export const trackPurchase = (
  pixelId: string | null | undefined,
  gaId: string | null | undefined,
  payload: { value: Money; orderId?: string; restaurantId?: string | null; customerPhone?: string | null },
) => {
  fireFbEvent('Purchase', pixelId, {
    value: payload.value,
    currency: 'BDT',
    content_ids: payload.orderId ? [payload.orderId] : undefined,
  });
  fireGaEvent('purchase', gaId, {
    transaction_id: payload.orderId,
    value: payload.value,
    currency: 'BDT',
  });
  logServerEvent({
    restaurantId: payload.restaurantId,
    customerPhone: payload.customerPhone,
    eventName: 'Purchase',
    value: payload.value,
    data: { orderId: payload.orderId },
  });
};

/** Checkout started — fired when user lands on checkout page with cart. */
export const trackInitiateCheckout = (
  pixelId: string | null | undefined,
  gaId: string | null | undefined,
  payload: { value: Money; numItems?: number; restaurantId?: string | null; customerPhone?: string | null },
) => {
  fireFbEvent('InitiateCheckout', pixelId, {
    value: payload.value,
    currency: 'BDT',
    num_items: payload.numItems,
  });
  fireGaEvent('begin_checkout', gaId, {
    currency: 'BDT',
    value: payload.value,
  });
  logServerEvent({
    restaurantId: payload.restaurantId,
    customerPhone: payload.customerPhone,
    eventName: 'InitiateCheckout',
    value: payload.value,
    data: { numItems: payload.numItems },
  });
};

/** Search performed (food / restaurant search). */
export const trackSearch = (
  pixelId: string | null | undefined,
  gaId: string | null | undefined,
  payload: { query: string; restaurantId?: string | null },
) => {
  fireFbEvent('Search', pixelId, { search_string: payload.query });
  fireGaEvent('search', gaId, { search_term: payload.query });
  logServerEvent({
    restaurantId: payload.restaurantId,
    eventName: 'Search',
    data: { query: payload.query },
  });
};

/** Payment method selected on checkout. */
export const trackAddPaymentInfo = (
  pixelId: string | null | undefined,
  gaId: string | null | undefined,
  payload: { value: Money; paymentMethod: string; restaurantId?: string | null; customerPhone?: string | null },
) => {
  fireFbEvent('AddPaymentInfo', pixelId, { value: payload.value, currency: 'BDT' });
  fireGaEvent('add_payment_info', gaId, {
    currency: 'BDT',
    value: payload.value,
    payment_type: payload.paymentMethod,
  });
  logServerEvent({
    restaurantId: payload.restaurantId,
    customerPhone: payload.customerPhone,
    eventName: 'AddPaymentInfo',
    value: payload.value,
    data: { paymentMethod: payload.paymentMethod },
  });
};

/** New user signup completed. */
export const trackCompleteRegistration = (
  pixelId: string | null | undefined,
  gaId: string | null | undefined,
  payload: { method?: string; userId?: string; restaurantId?: string | null; customerPhone?: string | null },
) => {
  fireFbEvent('CompleteRegistration', pixelId, { status: 'success' });
  fireGaEvent('sign_up', gaId, { method: payload.method || 'email' });
  logServerEvent({
    restaurantId: payload.restaurantId,
    customerPhone: payload.customerPhone,
    eventName: 'CompleteRegistration',
    data: { method: payload.method, userId: payload.userId },
  });
};
