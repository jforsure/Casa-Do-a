import { useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import type { LivePearlPlaceData, LivePlacePhoto } from '../data/resortData';

const PEARL_QUERY_KEY = 'Pearl of Morong Beach Resort, Morong, Bataan';

function isQuotaError(err: unknown): boolean {
  const text = String(err || '');
  return (
    text.includes('429') ||
    text.includes('RESOURCE_EXHAUSTED') ||
    text.includes('OVER_QUERY_LIMIT') ||
    text.includes('QuotaExceeded')
  );
}

export function usePearlPlaceData(enabled: boolean): {
  placeData: LivePearlPlaceData | null;
  loading: boolean;
  error: string | null;
} {
  const placesLibrary = useMapsLibrary('places');
  const [placeData, setPlaceData] = useState<LivePearlPlaceData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inFlightRef = useRef<{ key: string; promise: Promise<void> } | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!enabled || !placesLibrary) return;
    if (lastFetchedKeyRef.current === PEARL_QUERY_KEY) return;

    let cancelled = false;
    setLoading(true);
    setError(null);

    const runLookup = async () => {
      try {
        const { Place } = placesLibrary;
        const request = {
          textQuery: PEARL_QUERY_KEY,
          fields: [
            'id',
            'displayName',
            'formattedAddress',
            'location',
            'photos',
            'googleMapsURI',
            'rating',
            'userRatingCount',
          ],
          maxResultCount: 1,
          language: 'en',
          region: 'PH',
          internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
        };

        const { places } = await Place.searchByText(request);
        if (cancelled) return;

        lastFetchedKeyRef.current = PEARL_QUERY_KEY;

        const match = places?.[0];
        if (!match || !match.location) {
          setPlaceData(null);
          return;
        }

        const lat =
          typeof match.location.lat === 'function'
            ? match.location.lat()
            : Number(match.location.lat);
        const lng =
          typeof match.location.lng === 'function'
            ? match.location.lng()
            : Number(match.location.lng);

        const photos: LivePlacePhoto[] = (match.photos || [])
          .slice(0, 8)
          .map((photo) => ({
            uri: photo.getURI({ maxWidth: 1200 }),
            attributions: (photo.authorAttributions || []).map((attr) => ({
              displayName: attr.displayName || 'Google Maps Contributor',
              uri: attr.uri || null,
            })),
          }));

        setPlaceData({
          placeId: match.id,
          displayName: match.displayName || 'Pearl of Morong Beach Resort',
          formattedAddress:
            match.formattedAddress ||
            'Sitio Crossing, Brgy. Nagbalayong, Morong, Bataan 2108',
          location: { lat, lng },
          rating: match.rating ?? undefined,
          userRatingCount: match.userRatingCount ?? undefined,
          googleMapsURI: match.googleMapsURI ?? undefined,
          photos,
        });
      } catch (err) {
        if (cancelled) return;
        lastFetchedKeyRef.current = PEARL_QUERY_KEY;
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setError('Unable to load live Google Maps details right now.');
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
        inFlightRef.current = null;
      }
    };

    if (inFlightRef.current?.key === PEARL_QUERY_KEY) {
      void inFlightRef.current.promise;
    } else {
      const promise = runLookup();
      inFlightRef.current = { key: PEARL_QUERY_KEY, promise };
    }

    return () => {
      cancelled = true;
    };
  }, [enabled, placesLibrary]);

  return { placeData, loading, error };
}
