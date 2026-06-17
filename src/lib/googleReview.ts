/**
 * Build a direct Google Maps "Write a review" URL for a given Place ID.
 * The customer types the review themselves on Google's official page,
 * so this is fully Google-policy compliant (no fake submissions).
 */
export function buildGoogleReviewUrl(placeId: string): string {
  const id = encodeURIComponent(placeId.trim());
  return `https://search.google.com/local/writereview?placeid=${id}`;
}

export function buildGoogleReviewFallbackUrl(input: { restaurantName?: string | null; slug?: string | null }): string {
  const query = [input.restaurantName, input.slug]
    .map((value) => value?.trim())
    .filter(Boolean)
    .join(' ');

  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query || 'restaurant')}`;
}

/** Quick sanity check (not a strict validator — Google IDs vary). */
export function isLikelyValidPlaceId(placeId: string | null | undefined): boolean {
  if (!placeId) return false;
  const v = placeId.trim();
  return v.length >= 10 && /^[A-Za-z0-9_-]+$/.test(v);
}
