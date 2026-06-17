import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

export interface CustomerMenuItem {
  id: string;
  name: string;
  price: number;
  image: string | null;
  category: string;
  description: string | null;
  is_hot_deal: boolean;
}

export interface SelectedAddon {
  addon_option_id: string | null; // null when it's a free-text note
  name: string;
  extra_price: number;
}

export interface CustomerCartItem extends CustomerMenuItem {
  quantity: number;
  // Customization
  cart_line_id: string; // unique per cart line so two same items with diff addons are distinct
  addons: SelectedAddon[];
  note?: string;
}

export type OrderType = 'dine_in' | 'takeaway';

interface CartState {
  items: CustomerCartItem[];
  restaurantId: string | null;
  slug: string | null;
  tableNumber: number | null;
  customerName: string;
  orderType: OrderType;
  /** Wall-clock ms when the cart was last touched. Used to expire stale carts (>6h). */
  lastTouchedAt: number;
  setContext: (restaurantId: string, slug: string, tableNumber: number) => void;
  setCustomerName: (name: string) => void;
  setOrderType: (type: OrderType) => void;
  addItem: (item: CustomerMenuItem, addons?: SelectedAddon[], note?: string) => void;
  updateQuantity: (cartLineId: string, qty: number) => void;
  clear: () => void;
  getTotal: () => number;
  getItemCount: () => number;
}

const lineKey = (item: CustomerMenuItem, addons: SelectedAddon[], note?: string) => {
  const a = [...addons].map((x) => x.addon_option_id ?? `note:${x.name}`).sort().join('|');
  return `${item.id}::${a}::${(note || '').trim()}`;
};

const lineUnitPrice = (item: { price: number }, addons: SelectedAddon[]) =>
  Number(item.price) + addons.reduce((s, a) => s + Number(a.extra_price || 0), 0);

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;

export const useCustomerCart = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      restaurantId: null,
      slug: null,
      tableNumber: null,
      customerName: '',
      orderType: 'dine_in',
      lastTouchedAt: Date.now(),
      setContext: (restaurantId, slug, tableNumber) => {
        const cur = get();
        // If switching restaurant or table, blow away stale cart so users don't accidentally
        // place items from a previous venue. Same context = preserve cart.
        if (cur.restaurantId !== restaurantId || cur.tableNumber !== tableNumber) {
          set({
            restaurantId,
            slug,
            tableNumber,
            items: [],
            orderType: 'dine_in',
            customerName: '',
            lastTouchedAt: Date.now(),
          });
        } else {
          set({ restaurantId, slug, tableNumber, lastTouchedAt: Date.now() });
        }
      },
      setOrderType: (orderType) => set({ orderType, lastTouchedAt: Date.now() }),
      setCustomerName: (customerName) => set({ customerName, lastTouchedAt: Date.now() }),
      addItem: (item, addons = [], note) => {
        const key = lineKey(item, addons, note);
        const items = get().items;
        const existing = items.find((i) => i.cart_line_id === key);
        if (existing) {
          set({
            items: items.map((i) => (i.cart_line_id === key ? { ...i, quantity: i.quantity + 1 } : i)),
            lastTouchedAt: Date.now(),
          });
        } else {
          set({
            items: [
              ...items,
              { ...item, quantity: 1, cart_line_id: key, addons, note: note?.trim() || undefined },
            ],
            lastTouchedAt: Date.now(),
          });
        }
      },
      updateQuantity: (cartLineId, qty) => {
        if (qty <= 0) {
          set({ items: get().items.filter((i) => i.cart_line_id !== cartLineId), lastTouchedAt: Date.now() });
        } else {
          set({
            items: get().items.map((i) => (i.cart_line_id === cartLineId ? { ...i, quantity: qty } : i)),
            lastTouchedAt: Date.now(),
          });
        }
      },
      clear: () => set({ items: [], customerName: '', lastTouchedAt: Date.now() }),
      getTotal: () =>
        get().items.reduce((s, i) => s + lineUnitPrice(i, i.addons) * i.quantity, 0),
      getItemCount: () => get().items.reduce((s, i) => s + i.quantity, 0),
    }),
    {
      name: 'flavor_customer_cart_v1',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        items: state.items,
        restaurantId: state.restaurantId,
        slug: state.slug,
        tableNumber: state.tableNumber,
        customerName: state.customerName,
        orderType: state.orderType,
        lastTouchedAt: state.lastTouchedAt,
      }),
      // Drop the persisted cart if it's older than 6 hours — prevents zombie carts
      // from a previous visit reappearing days later.
      merge: (persisted, current) => {
        const p = (persisted as Partial<CartState> | undefined) ?? {};
        const stale = !p.lastTouchedAt || Date.now() - p.lastTouchedAt > SIX_HOURS_MS;
        if (stale) return { ...current };
        return { ...current, ...p };
      },
    }
  )
);

export { lineUnitPrice };
