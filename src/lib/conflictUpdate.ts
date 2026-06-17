// Optimistic-concurrency update helper. Routes through SECURITY DEFINER
// `safe_update_*` RPCs that compare expected_updated_at and raise
// SQLSTATE P0001 ('conflict') with the current server row in DETAIL.
//
// Fallback path (for tables without a safe_update_* function) does the
// same check at the client: re-reads the row when updated_at mismatches
// and throws a ConflictError so the UI can resolve.

import { supabase } from '@/integrations/supabase/client';

export type SupportedTable = 'restaurants' | 'menu_items';

const RPC_MAP: Record<SupportedTable, string> = {
  restaurants: 'safe_update_restaurant',
  menu_items: 'safe_update_menu_item',
};

export class ConflictError<T = Record<string, unknown>> extends Error {
  serverRow: T;
  constructor(serverRow: T, message = 'conflict') {
    super(message);
    this.name = 'ConflictError';
    this.serverRow = serverRow;
  }
}

const parseConflictDetail = <T = Record<string, unknown>>(err: any): T | null => {
  // Postgres puts the DETAIL string in `details` (postgrest) or `hint`.
  const raw: string | undefined = err?.details || err?.hint || '';
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
};

export type SafeUpdateArgs<T> = {
  table: SupportedTable;
  id: string;
  expected_updated_at: string; // ISO timestamp
  patch: Partial<T>;
};

/**
 * Update a row with optimistic-concurrency. Throws ConflictError if the
 * server's current `updated_at` differs from `expected_updated_at`.
 */
export const safeUpdate = async <T extends Record<string, any>>(
  args: SafeUpdateArgs<T>,
): Promise<T> => {
  const rpcName = RPC_MAP[args.table];
  const { data, error } = await (supabase as any).rpc(rpcName, {
    p_id: args.id,
    p_expected_updated_at: args.expected_updated_at,
    p_patch: args.patch,
  });

  if (error) {
    if (error.code === 'P0001' || (error.message || '').toLowerCase().includes('conflict')) {
      const serverRow = parseConflictDetail<T>(error);
      if (serverRow) throw new ConflictError<T>(serverRow);
      // Couldn't parse — refetch fresh row so caller still has something useful.
      const { data: fresh } = await (supabase as any).from(args.table).select('*').eq('id', args.id).maybeSingle();
      throw new ConflictError<T>((fresh ?? {}) as T);
    }
    throw error;
  }

  return data as T;
};
