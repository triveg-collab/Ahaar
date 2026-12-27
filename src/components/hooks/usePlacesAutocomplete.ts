import { useCallback, useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { VISAKHAPATNAM_CITY_CENTER } from '../../lib/location.ts';

export interface PlaceSuggestionItem {
  id: string;
  mainText: string;
  secondaryText: string;
  fullText: string;
  suggestion: google.maps.places.AutocompleteSuggestion;
}

export interface UsePlacesAutocompleteOptions {
  query: string;
  enabled?: boolean;
  debounceMs?: number;
  minLength?: number;
}

export interface UsePlacesAutocompleteResult {
  suggestions: PlaceSuggestionItem[];
  isLoading: boolean;
  error: string | null;
  quotaExceeded: boolean;
  isAvailable: boolean;
  resetSession: () => void;
  retry: () => void;
  getSessionToken: () => google.maps.places.AutocompleteSessionToken | null;
}

function isQuotaError(err: unknown): boolean {
  const msg = String(err instanceof Error ? err.message : err || '').toUpperCase();
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('QUOTA') ||
    msg.includes('429')
  );
}

/**
 * Modern Places API (New) autocomplete hook using AutocompleteSuggestion + AutocompleteSessionToken.
 * Biased to Visakhapatnam, India, with debouncing, request-key latching, and no auto-retry loops.
 */
export function usePlacesAutocomplete({
  query,
  enabled = true,
  debounceMs = 300,
  minLength = 2,
}: UsePlacesAutocompleteOptions): UsePlacesAutocompleteResult {
  const places = useMapsLibrary('places');

  const [suggestions, setSuggestions] = useState<PlaceSuggestionItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [retryCounter, setRetryCounter] = useState(0);

  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFetchedKeyRef = useRef<string>('');
  const requestSeqRef = useRef(0);

  const ensureSessionToken = useCallback(() => {
    if (!places) return null;
    if (!sessionTokenRef.current) {
      sessionTokenRef.current = new places.AutocompleteSessionToken();
    }
    return sessionTokenRef.current;
  }, [places]);

  const resetSession = useCallback(() => {
    sessionTokenRef.current = null;
    lastFetchedKeyRef.current = '';
    setSuggestions([]);
    setError(null);
  }, []);

  const retry = useCallback(() => {
    lastFetchedKeyRef.current = '';
    setError(null);
    setQuotaExceeded(false);
    setRetryCounter((n) => n + 1);
  }, []);

  const trimmed = query.trim();

  useEffect(() => {
    if (!enabled || !places) {
      setSuggestions([]);
      setIsLoading(false);
      return;
    }

    if (trimmed.length < minLength) {
      setSuggestions([]);
      setIsLoading(false);
      setError(null);
      lastFetchedKeyRef.current = '';
      return;
    }

    const requestKey = `${trimmed.toLowerCase()}|${retryCounter}`;
    if (lastFetchedKeyRef.current === requestKey) {
      return;
    }

    const seq = ++requestSeqRef.current;
    const timer = window.setTimeout(async () => {
      if (seq !== requestSeqRef.current) return;
      lastFetchedKeyRef.current = requestKey;
      setIsLoading(true);
      setError(null);

      try {
        const token = ensureSessionToken();
        const response = await places.AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: trimmed,
          sessionToken: token || undefined,
          includedRegionCodes: ['in'],
          language: 'en',
          region: 'IN',
          locationBias: {
            center: VISAKHAPATNAM_CITY_CENTER,
            radius: 22000,
          },
        });

        if (seq !== requestSeqRef.current) return;

        const rawList = Array.isArray(response?.suggestions) ? response.suggestions : [];
        const mapped: PlaceSuggestionItem[] = [];
        for (let i = 0; i < rawList.length; i++) {
          const item = rawList[i];
          const pred = item.placePrediction;
          if (!pred) continue;
          const mainText = pred.mainText?.text || pred.text?.text || '';
          const secondaryText = pred.secondaryText?.text || '';
          const fullText = pred.text?.text || [mainText, secondaryText].filter(Boolean).join(', ');
          mapped.push({
            id: pred.placeId || `pred_${i}_${mainText}`,
            mainText,
            secondaryText,
            fullText,
            suggestion: item,
          });
        }

        setSuggestions(mapped);
        setQuotaExceeded(false);
      } catch (err) {
        if (seq !== requestSeqRef.current) return;
        setSuggestions([]);
        if (isQuotaError(err)) {
          setQuotaExceeded(true);
          setError('Search quota reached temporarily. You can drop a pin directly on the map below.');
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        } else {
          setError('Unable to load search suggestions right now. Try selecting directly on the map.');
        }
      } finally {
        if (seq === requestSeqRef.current) {
          setIsLoading(false);
        }
      }
    }, debounceMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [trimmed, enabled, places, debounceMs, minLength, retryCounter, ensureSessionToken]);

  return {
    suggestions,
    isLoading,
    error,
    quotaExceeded,
    isAvailable: Boolean(places),
    resetSession,
    retry,
    getSessionToken: ensureSessionToken,
  };
}
