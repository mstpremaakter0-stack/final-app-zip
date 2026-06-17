// Lightweight customer account — email + phone + name.
// Stored in localStorage for fast access, mirrored to customer_accounts table
// so super admins can see all sign-ups for marketing.
import { supabase } from '@/integrations/supabase/client';
import { getDeviceId } from '@/lib/customerDevice';
import { userKey } from '@/lib/userScope';

export interface CustomerAccount {
  id?: string;
  email: string;
  phone: string;
  name?: string;
  marketing_consent?: boolean;
}

const BASE = 'flavor_customer_account';

export function getCustomerAccount(): CustomerAccount | null {
  try { return JSON.parse(localStorage.getItem(userKey(BASE)) || 'null'); } catch { return null; }
}

export function setCustomerAccount(a: CustomerAccount) {
  localStorage.setItem(userKey(BASE), JSON.stringify(a));
}

export function clearCustomerAccount() {
  localStorage.removeItem(userKey(BASE));
}

export async function signUpCustomer(input: { email: string; phone: string; name?: string; marketing_consent?: boolean }): Promise<CustomerAccount> {
  const email = input.email.trim().toLowerCase();
  const phone = input.phone.trim();
  const name = input.name?.trim() || null;
  const device_id = getDeviceId();

  // Try to find an existing account by email first (lightweight "login")
  // Uses SECURITY DEFINER RPC since the customer_accounts table is no
  // longer publicly readable.
  const { data: existingRows } = await (supabase as any).rpc(
    'customer_account_lookup_by_email',
    { _email: email },
  );
  const existing = Array.isArray(existingRows) ? existingRows[0] : existingRows;

  if (existing) {
    const acc: CustomerAccount = {
      id: existing.id,
      email: existing.email,
      phone: existing.phone,
      name: existing.name || name || undefined,
      marketing_consent: existing.marketing_consent ?? true,
    };
    setCustomerAccount(acc);
    return acc;
  }

  const { data, error } = await supabase
    .from('customer_accounts')
    .insert({
      email,
      phone,
      name,
      device_id,
      marketing_consent: input.marketing_consent ?? true,
    })
    .select('id,email,phone,name,marketing_consent')
    .single();

  if (error) throw new Error(error.message);

  const acc: CustomerAccount = {
    id: data.id,
    email: data.email,
    phone: data.phone,
    name: data.name || undefined,
    marketing_consent: data.marketing_consent,
  };
  setCustomerAccount(acc);
  return acc;
}
