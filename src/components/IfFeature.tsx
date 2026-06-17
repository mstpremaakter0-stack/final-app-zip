import { ReactNode } from 'react';
import { useRestaurantTier, TierFeature } from '@/hooks/useRestaurantTier';

interface Props {
  feature: TierFeature;
  restaurantId?: string;
  fallback?: ReactNode;
  /**
   * When true, render children while data is still loading (optimistic).
   * Default false → hide until we know for sure (prevents flashing OFF features).
   */
  optimistic?: boolean;
  children: ReactNode;
}

/**
 * Customer-side conditional wrapper.
 * Renders children only if the restaurant's tier/overrides include the given feature.
 * - If no restaurantId: renders children (cannot gate without context).
 * - While loading: renders fallback unless `optimistic`.
 */
export const IfFeature = ({ feature, restaurantId, fallback = null, optimistic = false, children }: Props) => {
  const { hasFeature, isLoading } = useRestaurantTier(restaurantId);
  if (!restaurantId) return <>{children}</>;
  if (isLoading) return <>{optimistic ? children : fallback}</>;
  return <>{hasFeature(feature) ? children : fallback}</>;
};
