export type RememberedOrderItem = {
  name: string;
  quantity: number;
  price: number;
};

export type RememberedOrder = {
  id: string;
  createdAt: string;
  tableNumber: number;
  total: number;
  status: string;
  customerName: string;
  items: RememberedOrderItem[];
};

type RestaurantMemory = {
  restaurantId: string;
  customerName: string | null;
  lastSeenAt: string;
  orders: RememberedOrder[];
};

import { userKey } from '@/lib/userScope';
const BASE = 'flavor_customer_memory_v1';

const readMemory = (): Record<string, RestaurantMemory> => {
  try {
    const raw = localStorage.getItem(userKey(BASE));
    return raw ? JSON.parse(raw) as Record<string, RestaurantMemory> : {};
  } catch {
    return {};
  }
};

const writeMemory = (memory: Record<string, RestaurantMemory>) => {
  try {
    localStorage.setItem(userKey(BASE), JSON.stringify(memory));
  } catch {
    /* ignore */
  }
};

export const getRestaurantCustomerMemory = (restaurantId: string | null | undefined) => {
  if (!restaurantId) return null;
  return readMemory()[restaurantId] || null;
};

export const rememberRestaurantOrder = (input: {
  restaurantId: string;
  customerName: string;
  order: RememberedOrder;
}) => {
  const memory = readMemory();
  const existing = memory[input.restaurantId];
  const orders = [input.order, ...(existing?.orders || []).filter((order) => order.id !== input.order.id)].slice(0, 12);

  memory[input.restaurantId] = {
    restaurantId: input.restaurantId,
    customerName: input.customerName || existing?.customerName || null,
    lastSeenAt: input.order.createdAt,
    orders,
  };

  writeMemory(memory);
};
