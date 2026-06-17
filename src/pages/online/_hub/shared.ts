import {
  Utensils, Coffee, ShoppingBasket, Apple, Pill, Cake, Pizza, Gift, Flower2,
} from 'lucide-react';

export type Tab = 'home' | 'coupons' | 'orders' | 'me';

export const hasCat = (r: any, key: string) => Array.isArray(r.online_categories) && r.online_categories.includes(key);

export const CATEGORIES = [
  { key: 'all', icon: Utensils, label: 'All', color: 'bg-yellow-100 text-yellow-700', match: () => true },
  { key: 'food', icon: Utensils, label: 'Food', color: 'bg-orange-100 text-orange-600', match: (r: any) => hasCat(r, 'food') || /food|restaurant|Rest/i.test(r.tagline || r.name) },
  { key: 'dessert', icon: Cake, label: 'Desserts', color: 'bg-pink-100 text-pink-600', match: (r: any) => hasCat(r, 'dessert') || /dessert|cake|sweet|Sweet/i.test(r.tagline || r.name) },
  { key: 'grocery', icon: ShoppingBasket, label: 'Grocery', color: 'bg-amber-100 text-amber-600', match: (r: any) => hasCat(r, 'grocery') || /grocery|market|Market/i.test(r.tagline || r.name) },
  { key: 'fruit', icon: Apple, label: 'Fruits', color: 'bg-red-100 text-red-600', match: (r: any) => hasCat(r, 'fruit') || /fruit|Fruit/i.test(r.tagline || r.name) },
  { key: 'pharma', icon: Pill, label: 'Pharmacy', color: 'bg-yellow-100 text-yellow-700', match: (r: any) => hasCat(r, 'pharma') || /pharma|medic|Medicine/i.test(r.tagline || r.name) },
  { key: 'tea', icon: Coffee, label: 'Tea Time', color: 'bg-rose-100 text-rose-600', match: (r: any) => hasCat(r, 'tea') || /tea|coffee|Tea/i.test(r.tagline || r.name) },
  { key: 'combo', icon: Pizza, label: 'Combos', color: 'bg-orange-100 text-orange-600', match: (r: any) => hasCat(r, 'combo') || /combo|deal|Offers/i.test(r.tagline || r.name) },
  { key: 'deal', icon: Gift, label: 'Deals', color: 'bg-fuchsia-100 text-fuchsia-600', match: (r: any) => hasCat(r, 'deal') || Number(r.online_min_order_amount || 999) <= 100 },
  { key: 'flower', icon: Flower2, label: 'Flowers', color: 'bg-pink-100 text-pink-500', match: (r: any) => hasCat(r, 'flower') || /flower|Flower/i.test(r.tagline || r.name) },
];

export const CAT_ITEM_REGEX: Record<string, RegExp> = {
  food: /food|meal|rice|biryani|burger|pizza|chicken|beef|fish|curry|kabab|Rice|Meat|Fish|Biryani/i,
  dessert: /dessert|cake|sweet|ice ?cream|pudding|Sweet|Cake|Ice Cream/i,
  grocery: /grocery|rice|oil|sugar|salt|flour|atta|dal|Groceries|Rice|Oil|Lentil/i,
  fruit: /fruit|apple|banana|mango|orange|grape|Fruit|Mango|Banana|Apple/i,
  pharma: /pharma|medic|tablet|syrup|ointment|Medicine|Tablet/i,
  tea: /tea|coffee|snack|biscuit|cookie|Tea|Coffee|Snacks|Biscuits/i,
  combo: /combo|set|meal|platter|Combo|Set/i,
  deal: /deal|offer|discount|special|Offers|Discount/i,
  flower: /flower|rose|bouquet|Flower|Rose/i,
};

export const STATUS_LABEL: Record<string, { text: string; cls: string }> = {
  pending: { text: 'Pending', cls: 'bg-amber-100 text-amber-800' },
  confirmed: { text: 'Confirm', cls: 'bg-blue-100 text-blue-800' },
  preparing: { text: 'Preparing', cls: 'bg-orange-100 text-orange-800' },
  ready: { text: 'Prepared', cls: 'bg-purple-100 text-purple-800' },
  picked_up: { text: 'On Rider', cls: 'bg-indigo-100 text-indigo-800' },
  delivered: { text: 'Delivered', cls: 'bg-green-100 text-green-800' },
  cancelled: { text: 'Cancel', cls: 'bg-red-100 text-red-800' },
};
