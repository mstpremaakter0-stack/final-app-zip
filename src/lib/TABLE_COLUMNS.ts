/**
 * Phase 7 — Centralized registry of remaining `select('*')` call-sites.
 *
 * These hooks/pages still use `.select('*')` which fetches every column
 * (3–5× the bandwidth we need on average and a PII-leak risk if columns
 * are added later). They are batched here so a future PR can replace each
 * `select('*')` with the explicit column list defined below.
 *
 * To migrate a file:
 *   1. Look up the table's actual column needs in the JSX / TSX consumers.
 *   2. Add the explicit list to `TABLE_COLUMNS` below (only the columns the
 *      UI actually reads).
 *   3. Replace `.select('*')` with `.select(TABLE_COLUMNS.<key>)`.
 *   4. Run `npx tsc --noEmit` and visually verify the affected page.
 *
 * Critical / high-traffic call-sites are listed first.
 */

// ──────────────────────────────────────────────────────────────────────
// Locations still using select('*') — keep in sync with `rg "select\('*'\)" src`
// ──────────────────────────────────────────────────────────────────────
export const PENDING_SELECT_STAR_LOCATIONS = [
  // ─── Hooks (data layer — highest priority) ─────────────────────────
  'src/hooks/useCashShifts.tsx:49,66,82,262',
  'src/hooks/useCustomerAccount.tsx:38,46',
  'src/hooks/useCustomerAddresses.tsx:37',
  'src/hooks/useCustomerAppSettings.tsx:52',
  'src/hooks/useDeliveryPricing.tsx:21',
  'src/hooks/useDeviceTracking.tsx:118',
  'src/hooks/useEngagement.tsx:64,91,129,141,219',
  'src/hooks/useEntryGrowth.tsx:9,22,56,83,108,155',
  'src/hooks/useEntryPortal.tsx:14,30,53',
  'src/hooks/useExpenses.tsx:37',
  'src/hooks/useInventory.tsx:45',
  'src/hooks/useLoyaltyOffers.tsx:42',
  'src/hooks/useLoyaltySettings.tsx:32,63',
  'src/hooks/useMemberships.tsx:68,121',
  'src/hooks/useMusicVibe.tsx:100',
  'src/hooks/useOnlineDelivery.tsx:91,295',
  'src/hooks/useOnlineReviews.tsx:47,140',
  'src/hooks/useOutsideShops.tsx:20',
  'src/hooks/useOwnerSettlement.tsx:24,95',
  'src/hooks/usePayoutAccounts.tsx:24,78',
  'src/hooks/usePlatformAds.tsx:31,46',

  // ─── Admin pages (medium priority — fewer concurrent users) ─────────
  'src/pages/admin/AdminBusinessAnalytics.tsx:29',
  'src/pages/admin/AdminCoupons.tsx:180',
  'src/pages/admin/AdminEntryUsers.tsx:23',
  'src/pages/admin/AdminHappyHour.tsx:22',
  'src/pages/admin/AdminLoyalty.tsx:22',
  'src/pages/admin/AdminRiderChat.tsx:42',
  'src/pages/admin/AdminSpins.tsx:32,39,43',

  // ─── Owner / rider pages ────────────────────────────────────────────
  'src/pages/owner/OnlineDelivery.tsx:795,796',
  'src/pages/owner/SurveySettings.tsx:48,58',
  'src/pages/rider/RiderEarnings.tsx:70',

  // ─── Shared components ──────────────────────────────────────────────
  'src/components/owner/OnlineOrderNotifier.tsx',
  'src/components/owner/PickupVerifyDialog.tsx',
  'src/components/rider/RiderInboxButton.tsx',
  'src/components/rider/RiderScoreCard.tsx',
  'src/components/rider/SettlementTrackingCard.tsx',
  'src/components/rider/TargetStreakCard.tsx',
  'src/components/shared/OrderChat.tsx',

  // ─── Internal libs ─────────────────────────────────────────────────
  'src/lib/conflictUpdate.ts:64',
] as const;

/**
 * Explicit column lists keyed by Supabase table name. Add an entry here
 * the first time you migrate a `select('*')` for a given table, then reuse
 * across every other call-site that touches the same table.
 *
 * Already migrated tables (top-20 most-used) live as `*_COLUMNS` constants
 * inside their consuming hooks — see `useRiderProfile`, `useUpsellRules`,
 * `useSupportConversations`, `useWhatsAppMarketing` for the established
 * pattern.
 */
export const TABLE_COLUMNS: Record<string, string> = {
  // Example (uncomment + extend as files are migrated):
  // entry_users: 'id, name, phone, email, wallet_balance, is_active, created_at, verification_status',
  // restaurant_expenses: 'id, restaurant_id, expense_date, amount, category, note, created_at',
  // platform_settings: 'id, happy_hour_enabled, happy_hour_start, happy_hour_end, loyalty_enabled, spin_enabled',
};

/** Convenience helper so consumers can import a single typed accessor. */
export function columnsFor(table: keyof typeof TABLE_COLUMNS): string {
  return TABLE_COLUMNS[table] ?? '*';
}
